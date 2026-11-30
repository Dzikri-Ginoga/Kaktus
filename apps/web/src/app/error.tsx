"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="w-full max-w-[390px] space-y-4 rounded-2xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-5 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-kaktus-danger" />
        <div>
          <h2 className="font-serif text-lg font-semibold text-kaktus-text">
            Terjadi kesalahan
          </h2>
          <p className="mt-1 text-xs text-kaktus-muted">
            Muat ulang halaman. Jika masih gagal, coba lagi nanti.
          </p>
        </div>
        <Button className="w-full" onClick={reset}>
          Coba lagi
        </Button>
      </div>
    </div>
  );
}
