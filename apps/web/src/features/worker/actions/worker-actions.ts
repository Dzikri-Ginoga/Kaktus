"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  CleanlinessStatus,
  Role,
  ValidationStatus,
  ChainStatus,
  Prisma,
} from "@prisma/client";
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
import {
  MAX_ATTEMPTS,
  MAX_AI_FAILURES,
  getEffectiveMaxAttempts,
} from "@/features/worker/monitoring-config";
import { decideChainOutcome } from "@/features/worker/monitoring-outcome";
import type { MonitoringActionResponse } from "@/types";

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
  input: MonitoringReportInput & { parentReportId?: string | null },
  userId: string,
  client: typeof db = db,
  deps: {
    cleanupPhotos?: (refs: string[]) => Promise<void>;
    aiClassifier?: (photoId: string) => Promise<{
      status: CleanlinessStatus;
      probMessy: number;
      modelName: string;
    }>;
    prefetchedPhoto?: { body: Buffer; mimeType: string };
  } = {},
): Promise<MonitoringActionResponse> {
  const beforeUrl = input.beforePhotoUrl;
  const afterUrl = input.afterPhotoUrl;
  if (!beforeUrl && !afterUrl)
    return {
      success: false,
      error: "Bukti foto (Sebelum atau Sesudah) wajib diunggah.",
    };

  const refsToVerify = [beforeUrl, afterUrl].filter(
    (x): x is string => x !== null,
  );
  for (const ref of refsToVerify) {
    if (!isPhotoOwnedBy(ref, userId))
      return {
        success: false,
        error: "Referensi foto tidak valid atau bukan milik Anda.",
      };
  }

  const access = await resolveRoomAccess(client, userId, input.roomToken);
  if (!access)
    return { success: false, error: "QR tidak dikenal. Periksa kode ruangan." };
  const { room, shift, status: validationStatus } = access;
  const compliant =
    input.cleanlinessStatus === "bersih" &&
    input.furnitureStatus === "rapi" &&
    input.outletsStatus === "normal" &&
    input.acStatus === "dingin" &&
    input.plantsStatus === "segar";

  let report: {
    id: string;
    parentReportId: string | null;
    attemptNumber: number;
  };
  try {
    report = await client.$transaction(async (tx) => {
      let rootId: string | null = null;
      let attemptNumber = 1;
      let effectiveMax = MAX_ATTEMPTS;
      const pendingForRoom = await tx.monitoringReport.findFirst({
        where: {
          workerId: userId,
          roomId: room.id,
          aiProcessed: false,
          chainStatus: ChainStatus.IN_PROGRESS,
        },
        select: { id: true },
      });
      if (pendingForRoom)
        throw new Error(
          "Foto sudah tersimpan. Gunakan Analisis ulang untuk mengulangi pemeriksaan AI.",
        );
      if (input.parentReportId) {
        const requested = await tx.monitoringReport.findUnique({
          where: { id: input.parentReportId },
          select: {
            id: true,
            parentReportId: true,
            roomId: true,
            workerId: true,
            chainStatus: true,
            extraAttempts: true,
            aiProcessed: true,
          },
        });
        if (
          !requested ||
          requested.roomId !== room.id ||
          requested.workerId !== userId
        )
          throw new Error("Chain monitoring tidak valid untuk ruangan ini.");
        rootId = requested.parentReportId ?? requested.id;
        const root = await tx.monitoringReport.findUnique({
          where: { id: rootId },
          select: { chainStatus: true, extraAttempts: true },
        });
        if (!root || root.chainStatus !== ChainStatus.IN_PROGRESS)
          throw new Error(
            "Chain monitoring ini sudah selesai atau dieskalasi.",
          );
        effectiveMax = getEffectiveMaxAttempts(
          MAX_ATTEMPTS,
          root.extraAttempts,
        );
        const pending = await tx.monitoringReport.findFirst({
          where: {
            OR: [{ id: rootId }, { parentReportId: rootId }],
            aiProcessed: false,
            chainStatus: ChainStatus.IN_PROGRESS,
          },
          select: { id: true },
        });
        if (pending)
          throw new Error(
            "Foto sudah tersimpan. Gunakan Analisis ulang untuk mengulangi pemeriksaan AI.",
          );
        const lastAttempt = await tx.monitoringReport.aggregate({
          where: {
            OR: [{ id: rootId }, { parentReportId: rootId }],
            aiProcessed: true,
          },
          _max: { attemptNumber: true },
        });
        attemptNumber = (lastAttempt._max.attemptNumber ?? 0) + 1;
        if (attemptNumber > effectiveMax)
          throw new Error(
            `Batas percobaan cleaning (${effectiveMax}) sudah tercapai.`,
          );
      }
      return tx.monitoringReport.create({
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
          parentReportId: rootId,
          attemptNumber,
        },
        select: { id: true, parentReportId: true, attemptNumber: true },
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Laporan gagal disimpan.";
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return {
        success: false,
        error:
          "Percobaan ini sudah diproses. Muat ulang halaman sebelum mengirim ulang.",
      };
    return { success: false, error: message };
  }

  const photoId = beforeUrl ?? afterUrl;
  if (!photoId)
    return { success: false, error: "Foto tidak tersedia untuk analisis." };
  const rootId = report.parentReportId ?? report.id;
  const root = await client.monitoringReport.findUnique({
    where: { id: rootId },
    select: { extraAttempts: true },
  });
  const effectiveMax = getEffectiveMaxAttempts(
    MAX_ATTEMPTS,
    root?.extraAttempts ?? 0,
  );
  try {
    const aiData = await classifyMonitoringPhoto(
      photoId,
      deps.aiClassifier,
      deps.prefetchedPhoto,
    );
    const outcome = decideChainOutcome(
      aiData.status,
      report.attemptNumber,
      effectiveMax,
    );
    await client.$transaction(async (tx) => {
      await tx.monitoringReport.update({
        where: { id: report.id },
        data: {
          aiStatus: aiData.status,
          aiProbMessy: aiData.probMessy,
          aiModelName: aiData.modelName,
          aiProcessed: true,
          retryReason: outcome.retryReason,
        },
      });
      if (outcome.chainStatus !== ChainStatus.IN_PROGRESS) {
        await tx.monitoringReport.updateMany({
          where: {
            OR: [{ id: rootId }, { parentReportId: rootId }],
            chainStatus: ChainStatus.IN_PROGRESS,
          },
          data: {
            chainStatus: outcome.chainStatus,
            finalizedAt: outcome.finalized ? new Date() : null,
            escalationReason: outcome.escalationReason,
          },
        });
      }
    });
    return {
      success: true,
      status: validationStatus,
      compliant,
      aiProcessed: true,
      reportId: report.id,
      chainStatus: outcome.chainStatus,
      attemptNumber: report.attemptNumber,
      canRetry: outcome.canRetry,
      chainFinalized: outcome.finalized,
      escalated: outcome.chainStatus === ChainStatus.ESCALATED,
      retryReason: outcome.retryReason,
      escalationReason: outcome.escalationReason,
      parentReportId: report.parentReportId,
      remainingAttempts: Math.max(0, effectiveMax - report.attemptNumber),
    };
  } catch (error) {
    const updated = await client.monitoringReport.update({
      where: { id: report.id },
      data: { aiFailureCount: { increment: 1 } },
      select: { aiFailureCount: true },
    });
    const isEscalated = updated.aiFailureCount >= MAX_AI_FAILURES;
    if (isEscalated) {
      await client.monitoringReport.updateMany({
        where: {
          OR: [{ id: rootId }, { parentReportId: rootId }],
          chainStatus: ChainStatus.IN_PROGRESS,
        },
        data: {
          chainStatus: ChainStatus.ESCALATED,
          escalationReason: "AI_FAILURE_LIMIT",
        },
      });
    }
    console.error("Monitoring classification failed", {
      reportId: report.id,
      photoId,
      aiFailureCount: updated.aiFailureCount,
      escalated: isEscalated,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      success: true,
      status: validationStatus,
      compliant,
      aiProcessed: false,
      reportId: report.id,
      chainStatus: isEscalated
        ? ChainStatus.ESCALATED
        : ChainStatus.IN_PROGRESS,
      attemptNumber: report.attemptNumber,
      canRetry: false,
      chainFinalized: false,
      escalated: isEscalated,
      retryReason: null,
      escalationReason: isEscalated ? "AI_FAILURE_LIMIT" : null,
      parentReportId: report.parentReportId,
      remainingAttempts: isEscalated
        ? 0
        : Math.max(0, effectiveMax - report.attemptNumber),
    };
  }
}

async function classifyMonitoringPhoto(
  photoId: string,
  aiClassifier?: (photoId: string) => Promise<{
    status: CleanlinessStatus;
    probMessy: number;
    modelName: string;
  }>,
  prefetchedPhoto?: { body: Buffer; mimeType: string },
) {
  if (aiClassifier) return aiClassifier(photoId);
  const aiUrl = process.env.AI_SERVICE_URL?.trim();
  if (!aiUrl) throw new Error("Layanan AI belum dikonfigurasi.");
  const photo = prefetchedPhoto ?? (await readMonitoringPhoto(photoId));
  const ext =
    photo.mimeType === "image/png"
      ? "png"
      : photo.mimeType === "image/webp"
        ? "webp"
        : "jpg";
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(photo.body)], `monitoring-photo.${ext}`, {
      type: photo.mimeType,
    }),
  );
  const aiKey = process.env.AI_INTERNAL_API_KEY?.trim();
  const endpoint = `${aiUrl.replace(/\/$/, "")}/room-cleanliness/predict`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: aiKey ? { "X-Internal-Api-Key": aiKey } : {},
    body: form,
    signal: AbortSignal.timeout(35000),
  });
  if (!response.ok) {
    let detailSnippet = "";
    try {
      detailSnippet = (await response.text()).slice(0, 300);
    } catch {
      // ignore read failure
    }
    throw new Error(
      `Prediksi AI gagal (HTTP ${response.status}, mime=${photo.mimeType}, bytes=${photo.body.byteLength}): ${detailSnippet}`,
    );
  }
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
  return {
    status: result.status as CleanlinessStatus,
    probMessy: result.prob_messy,
    modelName: result.model_name,
  };
}

export async function getActiveWorkerChainForRoomAction(roomId: string) {
  const workerId = await requireActiveWorker();
  if (!workerId) return null;
  return getActiveWorkerChainForRoom(workerId, roomId);
}

export async function getActiveWorkerChainForRoom(
  workerId: string,
  roomId: string,
) {
  const room = await db.room.findUnique({
    where: { id: roomId, isActive: true },
    select: { id: true, name: true, qrToken: true },
  });
  if (!room) return null;

  const access = await resolveRoomAccess(db, workerId, room.qrToken);
  if (!access) return null;

  const [root, pendingReport] = await Promise.all([
    db.monitoringReport.findFirst({
      where: {
        roomId,
        parentReportId: null,
        chainStatus: ChainStatus.IN_PROGRESS,
      },
      orderBy: { createdAt: "desc" },
      include: {
        room: { select: { id: true, name: true } },
        retryAttempts: {
          where: { aiProcessed: true },
          orderBy: { attemptNumber: "asc" },
          select: {
            id: true,
            attemptNumber: true,
            afterPhotoUrl: true,
            photoUrl: true,
            aiStatus: true,
            aiProbMessy: true,
            createdAt: true,
            retryReason: true,
          },
        },
      },
    }),
    db.monitoringReport.findFirst({
      where: {
        workerId,
        roomId,
        aiProcessed: false,
        chainStatus: ChainStatus.IN_PROGRESS,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        attemptNumber: true,
        createdAt: true,
        aiFailureCount: true,
        validationStatus: true,
        isCompliant: true,
        parentReportId: true,
      },
    }),
  ]);
  if (!root && !pendingReport) return null;
  if (!root && pendingReport) {
    return {
      rootId: pendingReport.parentReportId ?? pendingReport.id,
      roomId: room.id,
      roomName: room.name,
      chainStatus: ChainStatus.IN_PROGRESS,
      extraAttempts: 0,
      effectiveMax: MAX_ATTEMPTS,
      attempts: [],
      lastAttempt: undefined,
      canRetry: false,
      pendingReport,
    };
  }
  const activeRoot = root!;
  const allAttempts = [
    ...(activeRoot.aiProcessed
      ? [
          {
            id: activeRoot.id,
            attemptNumber: activeRoot.attemptNumber,
            afterPhotoUrl: activeRoot.afterPhotoUrl,
            photoUrl: activeRoot.photoUrl,
            aiStatus: activeRoot.aiStatus,
            aiProbMessy: activeRoot.aiProbMessy,
            createdAt: activeRoot.createdAt,
            retryReason: activeRoot.retryReason,
          },
        ]
      : []),
    ...activeRoot.retryAttempts,
  ].sort((a, b) => a.attemptNumber - b.attemptNumber);
  const lastProcessed = allAttempts.filter((a) => a.aiStatus).slice(-1)[0];
  const effectiveMax = getEffectiveMaxAttempts(
    MAX_ATTEMPTS,
    activeRoot.extraAttempts,
  );
  return {
    rootId: activeRoot.id,
    roomId: activeRoot.roomId,
    roomName: activeRoot.room?.name ?? "—",
    chainStatus: activeRoot.chainStatus,
    extraAttempts: activeRoot.extraAttempts,
    effectiveMax,
    attempts: allAttempts,
    lastAttempt: lastProcessed,
    canRetry:
      !pendingReport &&
      Boolean(
        lastProcessed &&
        lastProcessed.aiStatus !== CleanlinessStatus.CLEAN &&
        lastProcessed.attemptNumber < effectiveMax,
      ),
    pendingReport,
  };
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
  let prefetchedPhoto: { body: Buffer; mimeType: string } | undefined;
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
        where: {
          afterPhotoUrl: { contains: `sha-${photoHash}-` },
          aiProcessed: true,
        },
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
      if (!beforePhotoId) {
        prefetchedPhoto = { body: photoBytes, mimeType: afterPhoto.type };
      }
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

  const requestedParent = formData.get("parentReportId");
  const result = await createMonitoringReportCore(
    {
      ...parsed.data,
      beforePhotoUrl: beforePhotoId,
      afterPhotoUrl: afterPhotoId,
      viaManual: formData.get("via") === "manual",
      parentReportId:
        typeof requestedParent === "string" && requestedParent
          ? requestedParent
          : null,
    },
    workerId,
    db,
    { prefetchedPhoto },
  );

  if (result.success) {
    revalidatePath("/worker");
    revalidatePath("/worker/jadwal");
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
  }

  return result;
}

export async function discardPendingMonitoringReportCore(
  reportId: string,
  workerId: string,
  client: typeof db = db,
  cleanupPhoto: (ref: string) => Promise<void> = deleteMonitoringPhoto,
): Promise<{ success: true } | { success: false; error: string }> {
  const report = await client.monitoringReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      workerId: true,
      aiProcessed: true,
      chainStatus: true,
      afterPhotoUrl: true,
      photoUrl: true,
    },
  });
  if (!report || report.workerId !== workerId) {
    return {
      success: false,
      error: "Laporan tidak ditemukan atau bukan milik Anda.",
    };
  }
  if (report.aiProcessed || report.chainStatus !== ChainStatus.IN_PROGRESS) {
    return {
      success: false,
      error:
        "Hanya laporan pending yang belum dianalisis AI yang dapat dibatalkan.",
    };
  }

  await client.monitoringReport.delete({
    where: { id: report.id },
  });

  const refsToDelete = Array.from(
    new Set(
      [report.afterPhotoUrl, report.photoUrl].filter((x): x is string =>
        Boolean(x),
      ),
    ),
  );
  for (const ref of refsToDelete) {
    try {
      await cleanupPhoto(ref);
    } catch {
      // best effort cleanup
    }
  }

  return { success: true };
}

export async function discardPendingMonitoringReportAction(reportId: string) {
  const workerId = await requireActiveWorker();
  if (!workerId) {
    return { success: false as const, error: "Akses worker diperlukan." };
  }
  const result = await discardPendingMonitoringReportCore(reportId, workerId);
  if (result.success) {
    revalidatePath("/worker");
    revalidatePath("/worker/jadwal");
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
  }
  return result;
}

export async function retryMonitoringAnalysisAction(
  reportId: string,
): Promise<MonitoringActionResponse> {
  const workerId = await requireActiveWorker();
  if (!workerId) return { success: false, error: "Akses worker diperlukan." };

  const report = await db.monitoringReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      workerId: true,
      afterPhotoUrl: true,
      photoUrl: true,
      roomId: true,
      parentReportId: true,
      attemptNumber: true,
      aiFailureCount: true,
      validationStatus: true,
      isCompliant: true,
    },
  });
  if (!report || report.workerId !== workerId)
    return {
      success: false,
      error: "Laporan tidak ditemukan atau bukan milik Anda.",
    };
  const photoRef = report.afterPhotoUrl ?? report.photoUrl;
  if (!photoRef)
    return {
      success: false,
      error: "Foto tidak ditemukan. Silakan upload foto baru.",
    };

  const rootId = report.parentReportId ?? report.id;
  const root = await db.monitoringReport.findUnique({
    where: { id: rootId },
    select: { extraAttempts: true },
  });
  const effectiveMax = getEffectiveMaxAttempts(
    MAX_ATTEMPTS,
    root?.extraAttempts ?? 0,
  );

  try {
    const aiData = await classifyMonitoringPhoto(photoRef);
    const outcome = decideChainOutcome(
      aiData.status,
      report.attemptNumber,
      effectiveMax,
    );
    await db.$transaction(async (tx) => {
      await tx.monitoringReport.update({
        where: { id: report.id },
        data: {
          aiStatus: aiData.status,
          aiProbMessy: aiData.probMessy,
          aiModelName: aiData.modelName,
          aiProcessed: true,
          aiFailureCount: 0,
          retryReason: outcome.retryReason,
        },
      });
      if (outcome.chainStatus !== ChainStatus.IN_PROGRESS) {
        await tx.monitoringReport.updateMany({
          where: {
            OR: [{ id: rootId }, { parentReportId: rootId }],
            chainStatus: ChainStatus.IN_PROGRESS,
          },
          data: {
            chainStatus: outcome.chainStatus,
            finalizedAt: outcome.finalized ? new Date() : null,
            escalationReason: outcome.escalationReason,
          },
        });
      }
    });
    revalidatePath("/worker/monitoring");
    revalidatePath("/admin/monitoring");
    return {
      success: true,
      status: report.validationStatus,
      compliant: report.isCompliant,
      aiProcessed: true,
      reportId: report.id,
      chainStatus: outcome.chainStatus,
      attemptNumber: report.attemptNumber,
      canRetry: outcome.canRetry,
      chainFinalized: outcome.finalized,
      escalated: outcome.chainStatus === ChainStatus.ESCALATED,
      retryReason: outcome.retryReason,
      escalationReason: outcome.escalationReason,
      parentReportId: report.parentReportId,
      remainingAttempts: Math.max(0, effectiveMax - report.attemptNumber),
    };
  } catch (error) {
    const updated = await db.monitoringReport.update({
      where: { id: report.id },
      data: { aiFailureCount: { increment: 1 } },
      select: { aiFailureCount: true },
    });
    const isEscalated = updated.aiFailureCount >= MAX_AI_FAILURES;
    if (isEscalated) {
      await db.monitoringReport.updateMany({
        where: {
          OR: [{ id: rootId }, { parentReportId: rootId }],
          chainStatus: ChainStatus.IN_PROGRESS,
        },
        data: {
          chainStatus: ChainStatus.ESCALATED,
          escalationReason: "AI_FAILURE_LIMIT",
        },
      });
      revalidatePath("/worker/monitoring");
      revalidatePath("/admin/monitoring");
    }
    console.error("Retry monitoring analysis failed", {
      reportId,
      photoRef,
      aiFailureCount: updated.aiFailureCount,
      escalated: isEscalated,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    if (isEscalated) {
      return {
        success: true,
        status: report.validationStatus,
        compliant: report.isCompliant,
        aiProcessed: false,
        reportId: report.id,
        chainStatus: ChainStatus.ESCALATED,
        attemptNumber: report.attemptNumber,
        canRetry: false,
        chainFinalized: false,
        escalated: true,
        retryReason: null,
        escalationReason: "AI_FAILURE_LIMIT",
        parentReportId: report.parentReportId,
        remainingAttempts: 0,
      };
    }
    return {
      success: false,
      error: "Analisis AI gagal. Coba lagi.",
    };
  }
}
