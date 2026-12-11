"use server";

import { revalidatePath } from "next/cache";
import { CleanlinessStatus, Role, ValidationStatus } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  readMonitoringPhoto,
  uploadMonitoringPhoto,
  deleteMonitoringPhoto,
  isPhotoOwnedBy,
} from "@/lib/supabase-storage";

const reportSchema = z.object({
  roomToken: z.string().trim().min(8).max(200),
  cleanlinessStatus: z.enum(["bersih", "perlu_dibersihkan"]),
  furnitureStatus: z.enum(["rapi", "perlu_dirapikan"]),
  outletsStatus: z.enum(["normal", "rusak"]),
  acStatus: z.enum(["dingin", "tidak_dingin"]),
  plantsStatus: z.enum(["segar", "perlu_perawatan"]),
  notes: z.string().trim().max(1000).optional(),
});

export type MonitoringReportInput = z.infer<typeof reportSchema> & {
  beforePhotoUrl: string | null;
  afterPhotoUrl: string | null;
  viaManual: boolean;
};

async function resolveRoomAccess(
  client: typeof db,
  workerId: string,
  token: string,
) {
  const room = await client.room.findFirst({
    where: { qrToken: token, isActive: true },
    select: { id: true, name: true },
  });
  if (!room) return null;

  const now = new Date();
  const nearbyShifts = await client.workerShift.findMany({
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
  const access = await resolveRoomAccess(db, session.user.id, parsed.data);
  if (!access)
    return {
      success: false as const,
      error: "QR tidak dikenal. Periksa kode ruangan.",
    };
  return { success: true as const, room: access.room, status: access.status };
}

export async function createMonitoringReportCore(
  input: MonitoringReportInput,
  userId: string,
  client: typeof db = db,
  deps: {
    cleanupPhotos?: (refs: string[]) => Promise<void>;
    aiClassifier?: (
      photoId: string,
    ) => Promise<{
      status: CleanlinessStatus;
      probMessy: number;
      modelName: string;
    }>;
  } = {},
) {
  const beforeUrl = input.beforePhotoUrl;
  const afterUrl = input.afterPhotoUrl;

  // 1. Foto WAJIB: minimal salah satu harus ada
  if (!beforeUrl && !afterUrl) {
    return {
      success: false as const,
      error: "Bukti foto (Sebelum atau Sesudah) wajib diunggah.",
    };
  }

  // 2. Ownership foto
  const refsToVerify = [beforeUrl, afterUrl].filter(
    (x): x is string => x !== null,
  );
  for (const ref of refsToVerify) {
    if (!isPhotoOwnedBy(ref, userId)) {
      return {
        success: false as const,
        error: "Referensi foto tidak valid atau bukan milik Anda.",
      };
    }
  }

  const access = await resolveRoomAccess(client, userId, input.roomToken);
  if (!access) {
    return {
      success: false as const,
      error: "QR tidak dikenal. Periksa kode ruangan.",
    };
  }
  const { room, shift, status: validationStatus } = access;
  const compliant =
    input.cleanlinessStatus === "bersih" &&
    input.furnitureStatus === "rapi" &&
    input.outletsStatus === "normal" &&
    input.acStatus === "dingin" &&
    input.plantsStatus === "segar";

  try {
    const report = await client.monitoringReport.create({
      data: {
        workerId: userId,
        shiftId: shift?.id ?? null,
        roomId: room.id,
        cleanlinessStatus: input.cleanlinessStatus,
        furnitureStatus: input.furnitureStatus,
        outletsStatus: input.outletsStatus,
        acStatus: input.acStatus,
        plantsStatus: input.plantsStatus,
        isCompliant: compliant,
        validationStatus,
        validationReason:
          validationStatus === ValidationStatus.VALID
            ? null
            : validationStatus.replaceAll("_", " "),
        photoUrl: beforeUrl ?? afterUrl,
        beforePhotoUrl: beforeUrl,
        afterPhotoUrl: afterUrl,
        viaManual: input.viaManual,
        notes: input.notes || null,
      },
    });

    let aiResult: { status: CleanlinessStatus; probMessy: number } | null =
      null;
    const photoId = beforeUrl ?? afterUrl;

    if (photoId) {
      try {
        let aiData;
        if (deps.aiClassifier) {
          aiData = await deps.aiClassifier(photoId);
        } else {
          const aiUrl = process.env.AI_SERVICE_URL;
          if (aiUrl) {
            const photo = await readMonitoringPhoto(photoId);
            const form = new FormData();
            form.set(
              "file",
              new File([new Uint8Array(photo.body)], "monitoring-photo", {
                type: photo.mimeType,
              }),
            );
            const response = await fetch(
              `${aiUrl.replace(/\/$/, "")}/room-cleanliness/predict`,
              {
                method: "POST",
                body: form,
                signal: AbortSignal.timeout(15000),
              },
            );
            if (!response.ok)
              throw new Error(`Prediksi AI gagal (HTTP ${response.status}).`);
            const result: unknown = await response.json();
            if (
              typeof result !== "object" ||
              result === null ||
              !("status" in result) ||
              !("prob_messy" in result) ||
              !("model_name" in result) ||
              !["CLEAN", "MERAGUKAN", "MESSY"].includes(
                String(result.status),
              ) ||
              typeof result.prob_messy !== "number" ||
              !Number.isFinite(result.prob_messy) ||
              result.prob_messy < 0 ||
              result.prob_messy > 1 ||
              typeof result.model_name !== "string"
            )
              throw new Error("Respons AI tidak valid.");
            aiData = {
              status: result.status as CleanlinessStatus,
              probMessy: result.prob_messy,
              modelName: result.model_name,
            };
          }
        }

        if (aiData) {
          aiResult = { status: aiData.status, probMessy: aiData.probMessy };
          await client.monitoringReport.update({
            where: { id: report.id },
            data: {
              aiStatus: aiData.status,
              aiProbMessy: aiData.probMessy,
              aiModelName: aiData.modelName,
            },
          });
        }
      } catch (error) {
        console.error("Monitoring classification failed (non-blocking)", {
          reportId: report.id,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return {
      success: true as const,
      status: validationStatus,
      compliant,
      aiProcessed: aiResult !== null,
    };
  } catch {
    // Cleanup orphan photos if report create fails
    if (deps.cleanupPhotos) {
      try {
        await deps.cleanupPhotos(refsToVerify);
      } catch (cleanupErr) {
        console.error("Orphan photo cleanup failed", cleanupErr);
      }
    } else {
      for (const ref of refsToVerify) {
        try {
          await deleteMonitoringPhoto(ref);
        } catch {
          // best effort
        }
      }
    }
    return { success: false as const, error: "Laporan gagal disimpan." };
  }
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
      beforePhotoId = await uploadMonitoringPhoto(beforePhoto, session.user.id);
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
      afterPhotoId = await uploadMonitoringPhoto(afterPhoto, session.user.id);
    } catch (error) {
      return {
        success: false as const,
        error:
          error instanceof Error ? error.message : "Upload foto sesudah gagal.",
      };
    }
  }

  const result = await createMonitoringReportCore(
    {
      ...parsed.data,
      beforePhotoUrl: beforePhotoId,
      afterPhotoUrl: afterPhotoId,
      viaManual: formData.get("via") === "manual",
    },
    session.user.id,
    db,
  );

  if (result.success) {
    revalidatePath("/worker");
    revalidatePath("/worker/jadwal");
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
  }

  return result;
}
