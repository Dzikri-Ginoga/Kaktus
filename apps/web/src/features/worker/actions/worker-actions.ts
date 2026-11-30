"use server";

import { revalidatePath } from "next/cache";
import { Role, ValidationStatus } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { retryUploadMonitoringPhoto } from "@/lib/google-drive";

const reportSchema = z.object({
  roomToken: z.string().trim().min(8).max(200),
  cleanlinessStatus: z.enum(["bersih", "perlu_dibersihkan"]),
  furnitureStatus: z.enum(["rapi", "perlu_dirapikan"]),
  outletsStatus: z.enum(["normal", "rusak"]),
  acStatus: z.enum(["dingin", "tidak_dingin"]),
  plantsStatus: z.enum(["segar", "perlu_perawatan"]),
  notes: z.string().trim().max(1000).optional(),
});

async function resolveRoomAccess(workerId: string, token: string) {
  const room = await db.room.findFirst({
    where: { qrToken: token, isActive: true },
    select: { id: true, name: true },
  });
  if (!room) return null;

  const now = new Date();
  const nearbyShifts = await db.workerShift.findMany({
    where: {
      workerId,
      startsAt: { lte: new Date(now.getTime() + 2 * 60 * 60 * 1000) },
      endsAt: { gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
    },
    orderBy: { startsAt: "asc" },
  });
  const roomShift = nearbyShifts.find((item) => item.roomId === room.id);
  const activeRoomShift =
    roomShift && roomShift.startsAt <= now && roomShift.endsAt >= now
      ? roomShift
      : null;

  let status: ValidationStatus;
  if (!nearbyShifts.length) status = ValidationStatus.TANPA_JADWAL;
  else if (!roomShift) status = ValidationStatus.BUKAN_PETUGAS;
  else if (!activeRoomShift) status = ValidationStatus.DI_LUAR_JAM;
  else status = ValidationStatus.VALID;

  return { room, shift: activeRoomShift ?? roomShift ?? null, status, now };
}

export async function validateRoomTokenAction(token: string) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.WORKER)
    return { success: false as const, error: "Akses worker diperlukan." };
  const parsed = z.string().trim().min(8).max(200).safeParse(token);
  if (!parsed.success)
    return {
      success: false as const,
      error: "QR tidak dikenal. Periksa kode ruangan.",
    };
  const access = await resolveRoomAccess(session.user.id, parsed.data);
  if (!access)
    return {
      success: false as const,
      error: "QR tidak dikenal. Periksa kode ruangan.",
    };
  return { success: true as const, room: access.room, status: access.status };
}

export async function createMonitoringReportAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.WORKER)
    return { success: false as const, error: "Akses worker diperlukan." };
  const parsed = reportSchema.safeParse({
    roomToken: formData.get("roomToken"),
    cleanlinessStatus: formData.get("cleanlinessStatus"),
    furnitureStatus: formData.get("furnitureStatus"),
    outletsStatus: formData.get("outletsStatus"),
    acStatus: formData.get("acStatus"),
    plantsStatus: formData.get("plantsStatus"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success)
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data laporan tidak valid.",
    };

  const access = await resolveRoomAccess(
    session.user.id,
    parsed.data.roomToken,
  );
  if (!access)
    return {
      success: false as const,
      error: "QR tidak dikenal. Periksa kode ruangan.",
    };
  const { room, shift, status: validationStatus } = access;
  const compliant =
    parsed.data.cleanlinessStatus === "bersih" &&
    parsed.data.furnitureStatus === "rapi" &&
    parsed.data.outletsStatus === "normal" &&
    parsed.data.acStatus === "dingin" &&
    parsed.data.plantsStatus === "segar";

  const beforePhoto = formData.get("beforePhoto");
  let beforePhotoId: string | null = null;
  if (beforePhoto instanceof File && beforePhoto.size > 0) {
    if (beforePhoto.size > 5 * 1024 * 1024)
      return { success: false as const, error: "Foto sebelum maksimal 5 MB." };
    if (
      !new Set(["image/jpeg", "image/png", "image/webp"]).has(beforePhoto.type)
    )
      return {
        success: false as const,
        error: "Format foto sebelum harus JPEG, PNG, atau WEBP.",
      };
    try {
      beforePhotoId = await retryUploadMonitoringPhoto(
        beforePhoto,
        session.user.id,
      );
    } catch (error) {
      return {
        success: false as const,
        error:
          error instanceof Error ? error.message : "Upload foto sebelum gagal.",
      };
    }
  }

  const afterPhoto = formData.get("afterPhoto");
  let afterPhotoId: string | null = null;
  if (afterPhoto instanceof File && afterPhoto.size > 0) {
    if (afterPhoto.size > 5 * 1024 * 1024)
      return { success: false as const, error: "Foto sesudah maksimal 5 MB." };
    if (
      !new Set(["image/jpeg", "image/png", "image/webp"]).has(afterPhoto.type)
    )
      return {
        success: false as const,
        error: "Format foto sesudah harus JPEG, PNG, atau WEBP.",
      };
    try {
      afterPhotoId = await retryUploadMonitoringPhoto(
        afterPhoto,
        session.user.id,
      );
    } catch (error) {
      return {
        success: false as const,
        error:
          error instanceof Error ? error.message : "Upload foto sesudah gagal.",
      };
    }
  }

  try {
    await db.monitoringReport.create({
      data: {
        workerId: session.user.id,
        shiftId: shift?.id ?? null,
        roomId: room.id,
        cleanlinessStatus: parsed.data.cleanlinessStatus,
        furnitureStatus: parsed.data.furnitureStatus,
        outletsStatus: parsed.data.outletsStatus,
        acStatus: parsed.data.acStatus,
        plantsStatus: parsed.data.plantsStatus,
        isCompliant: compliant,
        validationStatus,
        validationReason:
          validationStatus === ValidationStatus.VALID
            ? null
            : validationStatus.replaceAll("_", " "),
        photoUrl: beforePhotoId ?? afterPhotoId,
        beforePhotoUrl: beforePhotoId,
        afterPhotoUrl: afterPhotoId,
        viaManual: formData.get("via") === "manual",
        notes: parsed.data.notes || null,
      },
    });
    revalidatePath("/worker");
    revalidatePath("/worker/jadwal");
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
    return { success: true as const, status: validationStatus, compliant };
  } catch {
    return { success: false as const, error: "Laporan gagal disimpan." };
  }
}
