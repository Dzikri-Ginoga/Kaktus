"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Camera,
  RefreshCw,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  discardPendingMonitoringReportAction,
  retryMonitoringAnalysisAction,
} from "@/features/worker/actions/worker-actions";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { attemptLabel } from "@/features/worker/monitoring-config";
import type { MonitoringActionResponse } from "@/types";

type SuccessMonitoringResponse = Extract<
  MonitoringActionResponse,
  { success: true }
>;

type RetryAlertProps = {
  response: SuccessMonitoringResponse;
  onRetryClick: () => void;
  onRetryResult?: (result: SuccessMonitoringResponse) => void;
  onDiscardSuccess?: () => void;
};

export function MonitoringRetryAlert({
  response,
  onRetryClick,
  onRetryResult,
  onDiscardSuccess,
}: RetryAlertProps) {
  const [retrying, startRetry] = useTransition();
  const [discarding, startDiscard] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (response.chainFinalized) {
    return (
      <div className="rounded-xl border border-kaktus-green/30 bg-kaktus-green-dark p-4 text-kaktus-green">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <p className="font-semibold">Ruangan sudah bersih</p>
            <p className="text-xs text-kaktus-green/80">
              Laporan berhasil diselesaikan. AI mendeteksi ruangan dalam kondisi
              bersih.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (response.escalated) {
    const isAIFailure = response.escalationReason === "AI_FAILURE_LIMIT";
    const isMaxAttempts = response.escalationReason === "MAX_ATTEMPTS_REACHED";

    return (
      <div className="rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-4 text-kaktus-danger">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <p className="font-semibold">
              {isAIFailure
                ? "Analisis AI gagal berulang kali"
                : isMaxAttempts
                  ? "Batas percobaan tercapai"
                  : "Perlu tinjauan admin"}
            </p>
            <p className="text-xs text-kaktus-danger/80">
              {isAIFailure
                ? "Sistem AI tidak dapat menganalisis foto. Laporan diteruskan ke admin untuk ditinjau."
                : isMaxAttempts
                  ? `Anda sudah mencoba ${response.attemptNumber} kali. Laporan diteruskan ke admin untuk ditinjau.`
                  : "Kondisi ruangan masih meragukan setelah beberapa percobaan. Laporan diteruskan ke admin untuk ditinjau."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!response.aiProcessed) {
    return (
      <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-kaktus-muted" />
          <div className="space-y-2 flex-1">
            <p className="font-semibold text-sm">Analisis AI gagal</p>
            <p className="text-xs text-kaktus-muted">
              Foto sudah tersimpan, tetapi analisis AI belum berhasil. Anda
              dapat mencoba analisis ulang foto yang sama atau membatalkan dan
              mengirim foto baru.
            </p>
            {error && <p className="text-xs text-kaktus-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={retrying || discarding}
                onClick={() => {
                  setError(null);
                  startRetry(async () => {
                    try {
                      const result = await retryMonitoringAnalysisAction(
                        response.reportId,
                      );
                      if (!result.success) {
                        setError(result.error);
                      } else if (onRetryResult) {
                        onRetryResult(result);
                      } else {
                        window.location.reload();
                      }
                    } catch {
                      setError(
                        "Koneksi ke server terputus saat menganalisis ulang. Coba lagi.",
                      );
                    }
                  });
                }}
              >
                {retrying ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Menganalisis...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Analisis ulang
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={retrying || discarding}
                onClick={() => {
                  setError(null);
                  startDiscard(async () => {
                    try {
                      const result = await discardPendingMonitoringReportAction(
                        response.reportId,
                      );
                      if (!result.success) {
                        setError(result.error);
                      } else if (onDiscardSuccess) {
                        onDiscardSuccess();
                      } else {
                        window.location.reload();
                      }
                    } catch {
                      setError(
                        "Gagal membatalkan laporan pending. Coba muat ulang halaman.",
                      );
                    }
                  });
                }}
              >
                <Camera className="h-3.5 w-3.5" />
                {discarding ? "Membatalkan..." : "Ganti foto baru"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (response.canRetry) {
    const statusText =
      response.retryReason === "AI_DETECTED_MESSY"
        ? "berantakan"
        : response.retryReason === "AI_DETECTED_MERAGUKAN"
          ? "meragukan"
          : "belum bersih";

    return (
      <div className="rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-4 text-kaktus-danger">
        <div className="flex items-start gap-3">
          <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <p className="font-semibold">
              Ruangan masih terdeteksi {statusText}
            </p>
            <p className="text-xs text-kaktus-danger/80">
              Lakukan pembersihan ulang pada area yang masih {statusText},
              kemudian unggah foto terbaru untuk pemeriksaan kembali.
            </p>
            <p className="text-xs text-kaktus-danger/70">
              {attemptLabel(
                response.attemptNumber,
                response.attemptNumber + response.remainingAttempts,
              )}
              {" · "}
              {response.remainingAttempts} percobaan tersisa
            </p>
            <Button size="sm" variant="primary" onClick={onRetryClick}>
              Bersihkan lagi
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

type AttemptHistoryProps = {
  attempts: Array<{
    attemptNumber: number;
    aiStatus: string | null;
    aiProbMessy: number | null;
    createdAt: Date;
    afterPhotoUrl: string | null;
    photoUrl: string | null;
  }>;
};

export function AttemptHistory({ attempts }: AttemptHistoryProps) {
  if (attempts.length === 0) return null;

  return (
    <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-4 space-y-3">
      <p className="text-sm font-semibold">Riwayat percobaan</p>
      <div className="space-y-2">
        {attempts.map((attempt) => (
          <div
            key={attempt.attemptNumber}
            className="flex items-center justify-between gap-3 rounded-lg border border-kaktus-border bg-kaktus-surface p-2 text-xs"
          >
            <div className="flex-1">
              <p className="font-medium">Percobaan {attempt.attemptNumber}</p>
              <p className="text-kaktus-muted">
                {formatJakartaDate(attempt.createdAt)}{" "}
                {formatJakartaTime(attempt.createdAt)}
              </p>
            </div>
            {attempt.aiStatus ? (
              <div className="text-right">
                <p
                  className={`font-semibold ${
                    attempt.aiStatus === "CLEAN"
                      ? "text-kaktus-green"
                      : attempt.aiStatus === "MESSY"
                        ? "text-kaktus-danger"
                        : "text-kaktus-muted"
                  }`}
                >
                  {attempt.aiStatus}
                </p>
                <p className="text-kaktus-muted">
                  {((attempt.aiProbMessy ?? 0) * 100).toFixed(0)}% messy
                </p>
              </div>
            ) : (
              <p className="text-kaktus-muted">Belum dianalisis</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
