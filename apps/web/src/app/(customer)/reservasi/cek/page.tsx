"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { AppHeader } from "@/components/shared/AppHeader";
import { BackButton } from "@/components/shared/BackButton";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { lookupBookingAction } from "@/features/booking/actions/lookup-booking";

export default function CekReservasiPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const res = await lookupBookingAction(code);
    if (!res.success) {
      setError(res.error);
      setIsLoading(false);
      return;
    }

    router.push(`/reservasi/${res.code}`);
  };

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader />
      <div className="mx-auto w-full max-w-3xl px-6 pt-4 pb-8 space-y-5 md:px-8 md:pt-8 md:pb-12 xl:max-w-4xl xl:px-12">
        <BackButton label="Kembali" />

        <div className="space-y-1.5">
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
            Cek reservasi
          </h1>
          <p className="text-xs text-kaktus-muted leading-relaxed">
            Masukkan kode booking Anda untuk melihat status HOLD, konfirmasi,
            atau detail ruangan.
          </p>
        </div>

        {error && (
          <div className="rounded-[12px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-3.5 text-xs text-kaktus-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bookingCode">Kode Booking *</Label>
            <Input
              id="bookingCode"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Contoh: BK-8842"
              className="uppercase tracking-wider font-semibold"
            />
          </div>

          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Mencari...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Cari Reservasi
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
