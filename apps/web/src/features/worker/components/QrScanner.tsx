"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff, Keyboard, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function QrScanner({
  onToken,
  allowManualToken = true,
}: {
  onToken: (token: string, via: "qr" | "manual") => void;
  allowManualToken?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<import("qr-scanner").default | null>(null);
  const handledRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [errorAttempts, setErrorAttempts] = useState(0);

  const stop = async () => {
    scannerRef.current?.stop();
    scannerRef.current?.destroy();
    scannerRef.current = null;
    setOpen(false);
    setFlashOn(false);
  };

  useEffect(
    () => () => {
      void stop();
    },
    [],
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) void stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const start = async () => {
    setError(null);
    handledRef.current = false;
    try {
      setOpen(true);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      const { default: QrScanner } = await import("qr-scanner");
      if (!videoRef.current) return;
      const scanner = new QrScanner(
        videoRef.current,
        (result) => {
          if (handledRef.current) return;
          handledRef.current = true;
          void stop();
          onToken(result.data.trim(), "qr");
        },
        {
          preferredCamera: "environment",
          highlightScanRegion: true,
          highlightCodeOutline: true,
          returnDetailedScanResult: true,
        },
      );
      scannerRef.current = scanner;
      await scanner.start();
      setHasFlash(await scanner.hasFlash());
    } catch (cause) {
      const message = cause instanceof Error ? cause.message.toLowerCase() : "";
      const isPermissionError =
        message.includes("notallowed") || message.includes("permission");

      if (isPermissionError) {
        setPermissionDenied(true);
        setErrorAttempts((prev) => prev + 1);
        setError("Izin kamera ditolak. Periksa pengaturan & coba lagi.");
      } else if (message.includes("notfound")) {
        setError(
          allowManualToken
            ? "Kamera tidak ditemukan. Gunakan input kode manual."
            : "Kamera tidak ditemukan. Pastikan perangkat memiliki kamera aktif atau hubungi admin.",
        );
      } else {
        setError(
          allowManualToken
            ? "Kamera tidak dapat dinyalakan. Gunakan input kode manual."
            : "Kamera tidak dapat dinyalakan. Periksa izin kamera atau hubungi admin.",
        );
      }
      await stop();
    }
  };

  const toggleFlash = async () => {
    if (!scannerRef.current) return;
    const next = !flashOn;
    try {
      await scannerRef.current.toggleFlash();
      setFlashOn(next);
    } catch {
      setHasFlash(false);
    }
  };

  return (
    <div className="space-y-3">
      {open ? (
        <div className="overflow-hidden rounded-2xl border border-kaktus-border bg-black">
          <video
            ref={videoRef}
            className="aspect-square w-full object-cover"
            muted
            playsInline
          />
          <div className="flex gap-2 p-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => void stop()}
            >
              <X className="h-4 w-4" />
              Tutup kamera
            </Button>
            {hasFlash && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void toggleFlash()}
              >
                {flashOn ? (
                  <FlashlightOff className="h-4 w-4" />
                ) : (
                  <Flashlight className="h-4 w-4" />
                )}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => void start()}
        >
          <Camera className="h-4 w-4" />
          Scan QR ruangan
        </Button>
      )}
      {error && (
        <p className="rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
          {error}
        </p>
      )}
      {permissionDenied && errorAttempts < 3 && (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => {
            setPermissionDenied(false);
            void start();
          }}
        >
          <Camera className="h-4 w-4" />
          Coba Lagi ({errorAttempts}/3)
        </Button>
      )}
      {allowManualToken ? (
        <div className="flex gap-2">
          <Input
            value={manual}
            onChange={(event) => setManual(event.target.value)}
            placeholder="Input kode ruangan manual"
          />
          <Button
            type="button"
            variant="outline"
            disabled={!manual.trim()}
            onClick={() => {
              onToken(manual.trim(), "manual");
              setManual("");
            }}
          >
            <Keyboard className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <p className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3 text-xs text-kaktus-muted">
          Input kode manual dinonaktifkan oleh admin. Gunakan kamera untuk Scan
          QR ruangan.
        </p>
      )}
    </div>
  );
}
