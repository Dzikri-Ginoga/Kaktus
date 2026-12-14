"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { CleanlinessStatus, Role, ValidationStatus } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { haversineDistanceMeters, isValidCoordinates } from "@/lib/geo";
import { getWorkerFeatureSettings } from "@/features/admin/queries/admin-queries";
import {
  uploadMonitoringPhotoBuffer,
  readMonitoringPhoto,
  uploadMonitoringPhoto,
  deleteMonitoringPhoto,
  isPhotoOwnedBy,
} from "@/lib/supabase-storage";
import { resolveShiftValidation } from "@/features/worker/shift-validation";
import { validateUploadedImageFile } from "@/lib/upload-validator";

const reportSchema = z.object({
  roomToken: z.string().trim().min(8).max(200),
  cleanlinessStatus: z.enum(["bersih", "perlu_dibersihkan"]),
  furnitureStatus: z.enum(["rapi", "perlu_dirapikan"]),
  outletsStatus: z.enum(["normal", "rusak"]),
  acStatus: z.enum(["dingin", "tidak_dingin"]),
  plantsStatus: z.enum(["segar", "perlu_perawatan"]),
  notes: z.string().trim().max(1000).optional(),
});

async function requireActiveWorker(): Promise<string | null> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.WORKER) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, isActive: true },
  });
  if (!user || !user.isActive || user.role !== Role.WORKER) return null;
  return user.id;
}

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
  const { shift, status } = resolveShiftValidation(nearbyShifts, room.id, now);

  return { room, shift, status, now };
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
  const workerId = await requireActiveWorker();
  if (!workerId)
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
  const access = await resolveRoomAccess(db, workerId, parsed.data);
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
    aiClassifier?: (photoId: string) => Promise<{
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
          const aiUrl = process.env.AI_SERVICE_URL?.trim();
          if (aiUrl) {
            const photo = await readMonitoringPhoto(photoId);
            const form = new FormData();
            form.set(
              "file",
              new File([new Uint8Array(photo.body)], "monitoring-photo", {
                type: photo.mimeType,
              }),
            );
            const aiKey = process.env.AI_INTERNAL_API_KEY?.trim();
            const headers: Record<string, string> = {};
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
  const workerId = await requireActiveWorker();
  if (!workerId)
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
      beforePhotoId = await uploadMonitoringPhoto(beforePhoto, workerId);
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
    const uploadValidation = validateUploadedImageFile(afterPhoto);
    if (!uploadValidation.valid) {
      if (beforePhotoId) {
        try {
          await deleteMonitoringPhoto(beforePhotoId);
        } catch {
          // best effort
        }
      }
      return { success: false as const, error: uploadValidation.error };
    }
    try {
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
        if (beforePhotoId) {
          try {
            await deleteMonitoringPhoto(beforePhotoId);
          } catch {
            // best effort
          }
        }
        return {
          success: false as const,
          error:
            "Foto ini sudah pernah digunakan pada laporan sebelumnya. Ambil foto baru kondisi ruangan saat ini.",
        };
      }
      afterPhotoId = await uploadMonitoringPhotoBuffer(
        photoBytes,
        afterPhoto.type,
        workerId,
        photoHash,
      );
    } catch (error) {
      if (beforePhotoId) {
        try {
          await deleteMonitoringPhoto(beforePhotoId);
        } catch {
          // best effort
        }
      }
      return {
        success: false as const,
        error: error instanceof Error ? error.message : "Upload foto gagal.",
      };
    }
  }

  if (!beforePhotoId && !afterPhotoId) {
    return {
      success: false as const,
      error: "Bukti foto (Sebelum atau Sesudah) wajib diunggah.",
    };
  }

  const result = await createMonitoringReportCore(
    {
      ...parsed.data,
      beforePhotoUrl: beforePhotoId,
      afterPhotoUrl: afterPhotoId,
      viaManual: formData.get("via") === "manual",
    },
    workerId,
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
