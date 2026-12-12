"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, ScanLine } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QrScanner } from "@/features/worker/components/QrScanner";
import { validateRoomTokenAction } from "@/features/worker/actions/worker-actions";
import {
  WORKER_STATUS_LABEL,
  workerStatusClass,
} from "@/features/worker/status";

export function WorkerScanFlow({
  allowManualToken = true,
}: {
  allowManualToken?: boolean;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [via, setVia] = useState<"qr" | "manual">("qr");
  const [roomName, setRoomName] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleToken = async (value: string, source: "qr" | "manual") => {
    setToken(value);
    setVia(source);
    setRoomName(null);
    setStatus(null);
    setError(null);
    setChecking(true);
    const result = await validateRoomTokenAction(value, source);
    setChecking(false);
    if (!result.success) {
      setToken(null);
      setError(result.error);
      return;
    }
    setRoomName(result.room.name);
    setStatus(result.status);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Scan QR ruangan</CardTitle>
          <p className="text-xs text-kaktus-muted">
            Arahkan kamera ke QR pada pintu ruangan. Kode divalidasi di server.
          </p>
        </CardHeader>
        <CardContent>
          <QrScanner
            allowManualToken={allowManualToken}
            onToken={(value, source) => void handleToken(value, source)}
          />
        </CardContent>
      </Card>
      {error && (
        <div className="flex gap-2 rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {checking && (
        <p className="flex items-center gap-2 text-xs text-kaktus-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memvalidasi kode ruangan...
        </p>
      )}
      {token && roomName && status && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-kaktus-green">
              <CheckCircle2 className="h-5 w-5" />
              <p className="text-sm font-semibold">{roomName}</p>
            </div>
            <p className="break-all rounded-xl bg-kaktus-surface-alt p-3 font-mono text-xs">
              {token}
            </p>
            <p
              className={`rounded-xl border p-3 text-xs ${workerStatusClass(status)}`}
            >
              {WORKER_STATUS_LABEL[status] ?? status}
            </p>
            <p className="text-xs text-kaktus-muted">
              Sumber: {via === "qr" ? "Scan QR" : "Input manual"}.
            </p>
            <a
              href={`/worker/monitoring?token=${encodeURIComponent(token)}&via=${via}`}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-kaktus-green-solid text-sm font-semibold text-kaktus-green-ink"
            >
              <ScanLine className="h-4 w-4" />
              Lanjut checklist
            </a>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
