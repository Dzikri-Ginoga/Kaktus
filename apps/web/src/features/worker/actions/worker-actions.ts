"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { CleanlinessStatus, Role, ValidationStatus } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { haversineDistanceMeters, isValidCoordinates } from "@/lib/geo";
import { getWorkerFeatureSettings } from "@/features/admin/queries/admin-queries";
import { uploadMonitoringPhotoBuffer } from "@/lib/supabase-storage";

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

async function isManualTokenAllowed() {
  const setting = await db.systemSetting.findUnique({
    where: { key: "worker_allow_manual_token" },
    select: { value: true },
  });
  return setting?.value !== "false";
}

export async function validateRoomTokenAction(
  token: string,
  via: "qr" | "manual" = "qr",
) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.WORKER)
    return { success: false as const, error: "Akses worker diperlukan." };
  if (via === "manual" && !(await isManualTokenAllowed())) {
    return {
      success: false as const,
      error:
        "Input kode ruangan manual sedang dinonaktifkan oleh admin. Gunakan Scan QR.",
    };
  }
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

  const settings = await getWorkerFeatureSettings();

  const isManualSubmission = formData.get("via") !== "qr";
  if (isManualSubmission && !settings.allowManualToken) {
    return {
      success: false as const,
      error:
        "Input kode ruangan manual sedang dinonaktifkan oleh admin. Gunakan Scan QR.",
    };
  }

  if (settings.cameraOnly && formData.get("photoSource") !== "camera") {
    return {
      success: false as const,
      error:
        "Admin mewajibkan pengambilan foto langsung dari kamera (upload galeri dinonaktifkan).",
    };
  }

  if (
    settings.geofenceEnabled &&
    settings.cafeLatitude !== null &&
    settings.cafeLongitude !== null
  ) {
    const rawLat = formData.get("workerLat");
    const rawLng = formData.get("workerLng");
    const workerLat = typeof rawLat === "string" ? Number(rawLat) : Number.NaN;
    const workerLng = typeof rawLng === "string" ? Number(rawLng) : Number.NaN;
    if (!isValidCoordinates(workerLat, workerLng)) {
      return {
        success: false as const,
        error:
          "Lokasi GPS diperlukan untuk mengirim laporan monitoring. Aktifkan izin lokasi lalu coba lagi.",
      };
    }
    const distanceMeters = Math.round(
      haversineDistanceMeters(
        workerLat,
        workerLng,
        settings.cafeLatitude,
        settings.cafeLongitude,
      ),
    );
    if (distanceMeters > settings.geofenceRadiusMeters) {
      return {
        success: false as const,
        error: `Lokasi Anda berada ${distanceMeters} m dari Kaktus Coffee Place (batas maksimal ${settings.geofenceRadiusMeters} m).`,
      };
    }
  }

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

  const afterPhoto = formData.get("afterPhoto");
  if (!(afterPhoto instanceof File) || afterPhoto.size === 0) {
    return {
      success: false as const,
      error: "Foto kondisi ruangan setelah monitoring wajib diunggah.",
    };
  }
  if (afterPhoto.size > 5 * 1024 * 1024) {
    return { success: false as const, error: "Foto maksimal 5 MB." };
  }
  if (
    !new Set(["image/jpeg", "image/png", "image/webp"]).has(afterPhoto.type)
  ) {
    return {
      success: false as const,
      error: "Format foto harus JPEG, PNG, atau WEBP.",
    };
  }

  // Read photo bytes once: used for SHA-256 dedup, Supabase upload, and AI CV without redundant downloads.
  const photoBytes = Buffer.from(await afterPhoto.arrayBuffer());
  const photoHash = createHash("sha256")
    .update(photoBytes)
    .digest("hex")
    .slice(0, 16);

  const duplicateReport = await db.monitoringReport.findFirst({
    where: { afterPhotoUrl: { contains: `sha-${photoHash}-` } },
    select: { id: true },
  });
  if (duplicateReport) {
    return {
      success: false as const,
      error:
        "Foto ini sudah pernah digunakan pada laporan sebelumnya. Ambil foto baru kondisi ruangan saat ini.",
    };
  }

  let afterPhotoId: string;
  try {
    afterPhotoId = await uploadMonitoringPhotoBuffer(
      photoBytes,
      afterPhoto.type,
      session.user.id,
      photoHash,
    );
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Upload foto gagal.",
    };
  }

  try {
    let finalValidationStatus: ValidationStatus = validationStatus;
    let finalValidationReason =
      validationStatus === ValidationStatus.VALID
        ? null
        : validationStatus.replaceAll("_", " ");

    const report = await db.monitoringReport.create({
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
        validationStatus: finalValidationStatus,
        validationReason: finalValidationReason,
        photoUrl: afterPhotoId,
        beforePhotoUrl: null,
        afterPhotoUrl: afterPhotoId,
        viaManual: formData.get("via") === "manual",
        notes: parsed.data.notes || null,
      },
    });
    let aiResult: { status: CleanlinessStatus; probMessy: number } | null =
      null;
    const aiUrl = process.env.AI_SERVICE_URL;
    if (!aiUrl) {
      console.warn("Monitoring classification skipped", {
        reportId: report.id,
        reason: "AI_SERVICE_URL unset",
      });
    }
    if (aiUrl) {
      try {
        const form = new FormData();
        form.set(
          "file",
          new File([new Uint8Array(photoBytes)], "monitoring-photo", {
            type: afterPhoto.type,
          }),
        );
        const headers: Record<string, string> = {};
        const aiKey = process.env.AI_INTERNAL_API_KEY?.trim();
        if (aiKey) headers["X-Internal-Api-Key"] = aiKey;
        const response = await fetch(
          `${aiUrl.replace(/\/$/, "")}/room-cleanliness/predict`,
          {
            method: "POST",
            headers,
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
          !["CLEAN", "MERAGUKAN", "MESSY"].includes(String(result.status)) ||
          typeof result.prob_messy !== "number" ||
          !Number.isFinite(result.prob_messy) ||
          result.prob_messy < 0 ||
          result.prob_messy > 1 ||
          typeof result.model_name !== "string"
        )
          throw new Error("Respons AI tidak valid.");
        aiResult = {
          status: result.status as CleanlinessStatus,
          probMessy: result.prob_messy,
        };

        // Cross-check checklist vs AI prediction
        if (
          parsed.data.cleanlinessStatus === "bersih" &&
          aiResult.status === CleanlinessStatus.MESSY
        ) {
          finalValidationStatus = ValidationStatus.MERAGUKAN;
          finalValidationReason =
            "Checklist 'Bersih' tidak sesuai hasil AI (MESSY)";
        } else if (
          aiResult.status === CleanlinessStatus.MERAGUKAN &&
          finalValidationStatus === ValidationStatus.VALID
        ) {
          finalValidationStatus = ValidationStatus.MERAGUKAN;
          finalValidationReason =
            "Kondisi foto berada di zona meragukan AI, perlu tinjauan admin";
        }

        await db.monitoringReport.update({
          where: { id: report.id },
          data: {
            aiStatus: aiResult.status,
            aiProbMessy: aiResult.probMessy,
            aiModelName: result.model_name,
            validationStatus: finalValidationStatus,
            validationReason: finalValidationReason,
          },
        });
      } catch (error) {
        console.error("Monitoring classification failed", {
          reportId: report.id,
          error: error instanceof Error ? error.message : "Unknown error",
        });
        aiResult = null;
      }
    }
    revalidatePath("/worker");
    revalidatePath("/worker/jadwal");
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
    return {
      success: true as const,
      status: finalValidationStatus,
      compliant,
      aiProcessed: aiResult !== null,
    };
  } catch {
    return { success: false as const, error: "Laporan gagal disimpan." };
  }
}
