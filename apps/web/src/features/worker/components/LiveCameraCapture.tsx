"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const MAX_CAPTURE_WIDTH = 1280;
const JPEG_QUALITY = 0.82;

export function LiveCameraCapture({
  file,
  onCapture,
}: {
  file: File | null;
  onCapture: (file: File | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [open, setOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopStream();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopStream();
    };
  }, [stopStream]);

  const startCamera = async () => {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("Kamera browser tidak tersedia pada perangkat ini.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message.toLowerCase() : "";
      if (msg.includes("permission") || msg.includes("notallowed")) {
        setError(
          "Izin kamera ditolak. Aktifkan izin kamera pada browser Anda.",
        );
      } else {
        setError("Kamera tidak dapat dibuka. Periksa perangkat kamera Anda.");
      }
      stopStream();
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }

    const scale = Math.min(1, MAX_CAPTURE_WIDTH / video.videoWidth);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Gagal memproses gambar kamera.");
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Gagal menangkap foto. Coba lagi.");
          return;
        }
        const capturedFile = new File(
          [blob],
          `live-monitoring-${Date.now()}.jpg`,
          { type: "image/jpeg" },
        );
        stopStream();
        onCapture(capturedFile);
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  };

  return (
    <div className="space-y-2.5">
      {open ? (
        <div className="overflow-hidden rounded-2xl border border-kaktus-border bg-black">
          <video
            ref={videoRef}
            className="aspect-video w-full object-cover"
            muted
            playsInline
          />
          <div className="flex gap-2 p-3">
            <Button
              type="button"
              className="flex-1"
              size="sm"
              onClick={captureFrame}
            >
              <Camera className="h-4 w-4" />
              Ambil Foto
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={stopStream}
            >
              <X className="h-4 w-4" />
              Batal
            </Button>
          </div>
        </div>
      ) : previewUrl ? (
        <div className="space-y-2 rounded-2xl border border-kaktus-border bg-kaktus-surface-alt p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Preview foto monitoring"
            className="max-h-56 w-full rounded-xl object-cover"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-kaktus-green">
              Foto kamera langsung siap dikirim
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onCapture(null);
                void startCamera();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Ambil Ulang
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="h-12 w-full"
          onClick={() => void startCamera()}
        >
          <Camera className="h-4 w-4" />
          Buka Kamera Langsung
        </Button>
      )}

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
