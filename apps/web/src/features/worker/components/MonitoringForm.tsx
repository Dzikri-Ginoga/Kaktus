"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  createMonitoringReportAction,
  validateRoomTokenAction,
  getActiveWorkerChainForRoomAction,
} from "@/features/worker/actions/worker-actions";
import {
  MonitoringRetryAlert,
  AttemptHistory,
} from "@/features/worker/components/MonitoringRetryAlert";
import { attemptLabel } from "@/features/worker/monitoring-config";
import type { MonitoringActionResponse } from "@/types";
import { QrScanner } from "@/features/worker/components/QrScanner";
import { LiveCameraCapture } from "@/features/worker/components/LiveCameraCapture";
import { haversineDistanceMeters } from "@/lib/geo";
import { compressImageForUpload } from "@/lib/image-compress";
import {
  WORKER_STATUS_LABEL,
  workerStatusClass,
} from "@/features/worker/status";

type Validation =
  | { success: true; room: { id: string; name: string }; status: string }
  | { success: false; error: string };

const OPTIONS = {
  cleanlinessStatus: [
    ["bersih", "Bersih"],
    ["perlu_dibersihkan", "Perlu dibersihkan"],
  ],
  furnitureStatus: [
    ["rapi", "Rapi"],
    ["perlu_dirapikan", "Perlu dirapikan"],
  ],
  outletsStatus: [
    ["normal", "Normal"],
    ["rusak", "Bermasalah"],
  ],
  acStatus: [
    ["dingin", "Dingin"],
    ["tidak_dingin", "Tidak dingin"],
  ],
  plantsStatus: [
    ["segar", "Segar"],
    ["perlu_perawatan", "Perlu perawatan"],
  ],
} as const;

const LABELS: Record<string, string> = {
  cleanlinessStatus: "Kebersihan",
  furnitureStatus: "Furnitur",
  outletsStatus: "Stopkontak",
  acStatus: "AC",
  plantsStatus: "Tanaman",
};

export function MonitoringForm({
  initialToken,
  initialVia,
  initialValidation,
  allowManualToken = true,
  cameraOnly = false,
  geofenceEnabled = false,
  cafeLatitude = null,
  cafeLongitude = null,
  geofenceRadiusMeters = 100,
}: {
  initialToken?: string;
  initialVia?: "qr" | "manual";
  initialValidation?: Validation;
  allowManualToken?: boolean;
  cameraOnly?: boolean;
  geofenceEnabled?: boolean;
  cafeLatitude?: number | null;
  cafeLongitude?: number | null;
  geofenceRadiusMeters?: number;
}) {
  const [token, setToken] = useState(initialToken ?? "");
  const [via, setVia] = useState<"qr" | "manual">(initialVia ?? "manual");
  const [roomName, setRoomName] = useState(
    initialValidation?.success ? initialValidation.room.name : "",
  );
  const [roomId, setRoomId] = useState(
    initialValidation?.success ? initialValidation.room.id : "",
  );
  const [status, setStatus] = useState(
    initialValidation?.success ? initialValidation.status : "",
  );
  const [tokenError, setTokenError] = useState(
    initialValidation && !initialValidation.success
      ? initialValidation.error
      : "",
  );
  const [checking, setChecking] = useState(false);
  const [afterPhoto, setAfterPhoto] = useState<File | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [monitoringResponse, setMonitoringResponse] = useState<Extract<
    MonitoringActionResponse,
    { success: true }
  > | null>(null);
  const [activeChain, setActiveChain] = useState<{
    rootId: string;
    effectiveMax: number;
    attempts: Array<{
      id: string;
      attemptNumber: number;
      afterPhotoUrl: string | null;
      photoUrl: string | null;
      aiStatus: string | null;
      aiProbMessy: number | null;
      createdAt: Date;
      retryReason: string | null;
    }>;
  } | null>(null);
  const [parentReportId, setParentReportId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const geofenceActive =
    geofenceEnabled && cafeLatitude !== null && cafeLongitude !== null;
  const [gpsState, setGpsState] = useState<{
    loading: boolean;
    lat: number | null;
    lng: number | null;
    distanceMeters: number | null;
    error: string | null;
  }>({
    loading: geofenceActive,
    lat: null,
    lng: null,
    distanceMeters: null,
    error: null,
  });

  const refreshLocation = useCallback(() => {
    if (!geofenceActive || cafeLatitude === null || cafeLongitude === null) {
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsState({
        loading: false,
        lat: null,
        lng: null,
        distanceMeters: null,
        error: "Browser tidak mendukung deteksi lokasi GPS.",
      });
      return;
    }
    setGpsState((prev) => ({ ...prev, loading: true, error: null }));
    const onSuccess = (pos: GeolocationPosition) => {
      const dist = Math.round(
        haversineDistanceMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          cafeLatitude,
          cafeLongitude,
        ),
      );
      setGpsState({
        loading: false,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        distanceMeters: dist,
        error: null,
      });
    };
    const onFinalError = (err: GeolocationPositionError) => {
      const message =
        err.code === 1
          ? "Izin lokasi ditolak oleh browser. Izinkan akses lokasi di pengaturan situs lalu coba lagi."
          : err.code === 2
            ? "Sinyal lokasi tidak tersedia saat ini. Pastikan GPS/Wi-Fi aktif lalu coba lagi."
            : "Waktu deteksi lokasi habis. Coba ulangi atau pindah ke area dengan sinyal lebih baik.";
      setGpsState({
        loading: false,
        lat: null,
        lng: null,
        distanceMeters: null,
        error: message,
      });
    };
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === 2 || err.code === 3) {
          navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 60000,
          });
          return;
        }
        onFinalError(err);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  }, [geofenceActive, cafeLatitude, cafeLongitude]);

  useEffect(() => {
    if (geofenceActive) {
      refreshLocation();
    }
  }, [geofenceActive, refreshLocation]);

  const syncRoomChain = useCallback(async (targetRoomId: string) => {
    const chain = await getActiveWorkerChainForRoomAction(targetRoomId);
    if (!chain) {
      setActiveChain(null);
      setParentReportId(null);
      return;
    }
    setActiveChain(chain);
    setParentReportId(chain.attempts.length > 0 ? chain.rootId : null);
    if (chain.pendingReport) {
      setMonitoringResponse({
        success: true,
        status: chain.pendingReport.validationStatus,
        compliant: chain.pendingReport.isCompliant,
        aiProcessed: false,
        reportId: chain.pendingReport.id,
        chainStatus: chain.chainStatus,
        attemptNumber: chain.pendingReport.attemptNumber,
        canRetry: false,
        chainFinalized: false,
        escalated: false,
        retryReason: null,
        escalationReason: null,
        parentReportId: chain.pendingReport.parentReportId,
        remainingAttempts: Math.max(
          0,
          chain.effectiveMax - chain.pendingReport.attemptNumber,
        ),
      });
    }
  }, []);

  useEffect(() => {
    if (!roomId) return;
    void syncRoomChain(roomId);
  }, [roomId, syncRoomChain]);

  const withinGeofence =
    !geofenceActive ||
    (gpsState.distanceMeters !== null &&
      gpsState.distanceMeters <= geofenceRadiusMeters);

  const handleToken = async (value: string, source: "qr" | "manual") => {
    setToken(value);
    setVia(source);
    setRoomName("");
    setRoomId("");
    setActiveChain(null);
    setParentReportId(null);
    setStatus("");
    setTokenError("");
    setChecking(true);
    const response = await validateRoomTokenAction(value, source);
    setChecking(false);
    if (!response.success) {
      setToken("");
      setTokenError(response.error);
      return;
    }
    setRoomName(response.room.name);
    setRoomId(response.room.id);
    setStatus(response.status);
    setMonitoringResponse(null);
    await syncRoomChain(response.room.id);
  };

  const handleFileSelected = async (selectedFile: File | null) => {
    if (!selectedFile) {
      setAfterPhoto(null);
      return;
    }
    setResult(null);
    setCompressingPhoto(true);
    try {
      const prepared = await compressImageForUpload(selectedFile);
      setAfterPhoto(prepared);
    } catch (error) {
      setAfterPhoto(null);
      setResult({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : "Gagal memproses foto. Coba pilih foto lain.",
      });
    } finally {
      setCompressingPhoto(false);
    }
  };

  const submit = (formData: FormData) => {
    if (!roomName) {
      setTokenError("Validasi kode ruangan terlebih dahulu.");
      return;
    }
    if (geofenceActive && !withinGeofence) {
      setResult({
        ok: false,
        text:
          gpsState.error ??
          `Anda berada di luar radius Kaktus Coffee (${gpsState.distanceMeters ?? "?"} m, maksimal ${geofenceRadiusMeters} m).`,
      });
      return;
    }
    if (!afterPhoto) {
      setResult({
        ok: false,
        text: cameraOnly
          ? "Ambil foto kondisi ruangan langsung dari kamera terlebih dahulu."
          : "Unggah foto kondisi ruangan setelah monitoring terlebih dahulu.",
      });
      return;
    }
    setResult(null);
    const data = formData;
    data.set("roomToken", token);
    data.set("via", via);
    data.set("afterPhoto", afterPhoto);
    data.set("photoSource", cameraOnly ? "camera" : "upload");
    if (parentReportId) data.set("parentReportId", parentReportId);
    if (gpsState.lat !== null && gpsState.lng !== null) {
      data.set("workerLat", String(gpsState.lat));
      data.set("workerLng", String(gpsState.lng));
    }
    startTransition(async () => {
      try {
        const response = await createMonitoringReportAction(data);
        if (!response.success) {
          setResult({
            ok: false,
            text: response.error ?? "Gagal mengirim laporan.",
          });
          return;
        }
        setMonitoringResponse(response);
        if (response.chainFinalized) {
          setResult({
            ok: true,
            text: `Laporan berhasil dikirim dan selesai diverifikasi (${response.status}).`,
          });
          formRef.current?.reset();
          setAfterPhoto(null);
          setToken("");
          setRoomName("");
          setRoomId("");
          setActiveChain(null);
          setParentReportId(null);
          setStatus("");
          setTokenError("");
        } else if (roomId) {
          await syncRoomChain(roomId);
        }
      } catch {
        setResult({
          ok: false,
          text: "Gagal mengirim foto ke server (koneksi terputus atau ukuran foto terlalu besar). Coba ulangi.",
        });
      }
    });
  };

  return (
    <form ref={formRef} action={submit} className="space-y-5">
      {monitoringResponse && (
        <>
          <MonitoringRetryAlert
            response={monitoringResponse}
            onRetryClick={() => {
              setMonitoringResponse(null);
              setResult(null);
            }}
            onRetryResult={(res) => {
              setMonitoringResponse(res);
              if (res.chainFinalized) {
                setResult({
                  ok: true,
                  text: `Laporan berhasil dikirim dan selesai diverifikasi (${res.status}).`,
                });
                formRef.current?.reset();
                setAfterPhoto(null);
                setToken("");
                setRoomName("");
                setRoomId("");
                setActiveChain(null);
                setParentReportId(null);
                setStatus("");
                setTokenError("");
              } else if (roomId) {
                void syncRoomChain(roomId);
              }
            }}
            onDiscardSuccess={() => {
              setMonitoringResponse(null);
              setResult(null);
              setAfterPhoto(null);
              if (roomId) {
                void syncRoomChain(roomId);
              }
            }}
          />
          {activeChain && <AttemptHistory attempts={activeChain.attempts} />}
        </>
      )}
      {geofenceActive && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
            gpsState.loading
              ? "border-kaktus-border bg-kaktus-surface-alt text-kaktus-muted"
              : withinGeofence
                ? "border-kaktus-green/30 bg-kaktus-green-dark text-kaktus-green"
                : "border-kaktus-danger/30 bg-kaktus-danger-dark text-kaktus-danger"
          }`}
        >
          <div className="flex items-center gap-2">
            {gpsState.loading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <MapPin className="h-4 w-4 shrink-0" />
            )}
            <span>
              {gpsState.loading
                ? "Mendeteksi lokasi GPS..."
                : gpsState.error
                  ? gpsState.error
                  : withinGeofence
                    ? `Dalam area Kaktus Coffee (±${gpsState.distanceMeters} m dari kafe)`
                    : `Di luar area Kaktus Coffee (±${gpsState.distanceMeters} m, batas maks. ${geofenceRadiusMeters} m)`}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshLocation}
            disabled={gpsState.loading}
            className="inline-flex items-center gap-1 rounded-lg border border-current/25 px-2 py-1 text-[11px] font-medium hover:opacity-80 disabled:opacity-50"
          >
            <RefreshCw className="h-3 w-3" />
            Perbarui
          </button>
        </div>
      )}
      {roomName && activeChain && (
        <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3">
          <p className="text-xs font-semibold text-kaktus-green">
            {attemptLabel(
              activeChain.attempts.length + 1,
              activeChain.effectiveMax,
            )}
          </p>
        </div>
      )}
      <div className="space-y-3">
        <Label>QR atau kode ruangan *</Label>
        {token ? (
          <div className="space-y-2 rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3">
            <p className="text-sm font-semibold">
              {roomName || "Memvalidasi..."}
            </p>
            {status && (
              <p
                className={`rounded-lg border p-2 text-xs ${workerStatusClass(status)}`}
              >
                {WORKER_STATUS_LABEL[status] ?? status}
              </p>
            )}
            <button
              type="button"
              className="text-xs font-semibold text-kaktus-green underline"
              onClick={() => {
                setToken("");
                setRoomName("");
                setStatus("");
              }}
            >
              Ganti kode
            </button>
          </div>
        ) : (
          <QrScanner
            allowManualToken={allowManualToken}
            onToken={(value, source) => void handleToken(value, source)}
          />
        )}
        {checking && (
          <p className="flex items-center gap-2 text-xs text-kaktus-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memvalidasi...
          </p>
        )}
        {tokenError && (
          <p className="flex gap-2 rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {tokenError}
          </p>
        )}
      </div>
      {Object.entries(OPTIONS).map(([key, choices]) => (
        <div key={key} className="space-y-2">
          <Label>{LABELS[key]}</Label>
          <select
            name={key}
            defaultValue={choices[0][0]}
            className="flex h-12 w-full rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm text-kaktus-text"
          >
            {choices.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="space-y-2">
        <Label>Foto kondisi ruangan setelah monitoring *</Label>
        {cameraOnly ? (
          <>
            <LiveCameraCapture file={afterPhoto} onCapture={setAfterPhoto} />
            <p className="text-[11px] text-kaktus-muted">
              Mode kamera langsung aktif (anti-galeri). Foto akan otomatis
              dinilai oleh AI kebersihan ruangan.
            </p>
          </>
        ) : (
          <>
            <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-muted hover:text-kaktus-text">
              {compressingPhoto ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">
                {compressingPhoto
                  ? "Memproses & mengompresi foto..."
                  : afterPhoto
                    ? `Terpilih: ${afterPhoto.name} (${Math.max(1, Math.round(afterPhoto.size / 1024))} KB)`
                    : "Unggah foto kondisi akhir ruangan"}
              </span>
              <Input
                className="hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                capture="environment"
                disabled={compressingPhoto}
                onChange={(e) => {
                  const selected = e.target.files?.[0] ?? null;
                  void handleFileSelected(selected);
                }}
              />
            </label>
            <p className="text-[11px] text-kaktus-muted">
              Foto kondisi akhir ruangan akan otomatis dinilai oleh AI
              kebersihan ruangan.
            </p>
          </>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Catatan</Label>
        <Textarea
          id="notes"
          name="notes"
          maxLength={1000}
          placeholder="Temuan atau tindakan yang dilakukan"
        />
      </div>
      {result && (
        <p
          className={`rounded-xl p-3 text-xs ${result.ok ? "bg-kaktus-green-dark text-kaktus-green" : "bg-kaktus-danger-dark text-kaktus-danger"}`}
        >
          {result.ok && <CheckCircle2 className="mr-1 inline h-4 w-4" />}
          {result.text}
        </p>
      )}
      <Button
        type="submit"
        className="w-full"
        disabled={
          pending ||
          compressingPhoto ||
          !roomName ||
          (geofenceActive && !withinGeofence) ||
          Boolean(
            monitoringResponse &&
            !monitoringResponse.aiProcessed &&
            !monitoringResponse.escalated,
          )
        }
      >
        {pending ? (
          "Menyimpan laporan..."
        ) : (
          <>
            <Camera className="h-4 w-4" />
            Simpan laporan
          </>
        )}
      </Button>
    </form>
  );
}
