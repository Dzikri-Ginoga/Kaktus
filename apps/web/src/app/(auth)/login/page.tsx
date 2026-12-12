"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { BackButton } from "@/components/shared/BackButton";
import { PasswordInput } from "@/components/shared/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { getAuthenticatedRole } from "@/features/auth/actions/auth-actions";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        setError("Nomor WhatsApp / email atau kata sandi salah.");
        setIsLoading(false);
        return;
      }

      const role = await getAuthenticatedRole();
      if (!role) {
        setError("Sesi login tidak tersimpan. Silakan coba lagi.");
        setIsLoading(false);
        return;
      }

      router.replace(
        role === "ADMIN" ? "/admin" : role === "WORKER" ? "/worker" : "/profil",
      );
      router.refresh();
    } catch {
      setError("Gagal masuk. Silakan coba lagi.");
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <BackButton label="Kembali" />

      <div className="space-y-1.5">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
          Masuk akun
        </h1>
        <p className="text-xs text-kaktus-muted leading-relaxed">
          Kelola reservasi, kumpulkan poin, atau akses operasional Kaktus
          Coffee.
        </p>
      </div>

      {error && (
        <div className="rounded-[12px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-3.5 text-xs text-kaktus-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Nomor WhatsApp atau Email *</Label>
          <Input
            id="identifier"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="08123456789 atau email@domain.com"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Kata Sandi *</Label>
          <PasswordInput
            id="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
          />
        </div>

        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Memproses...
            </>
          ) : (
            "Masuk"
          )}
        </Button>
      </form>

      <div className="pt-2 text-center text-xs text-kaktus-muted">
        Belum menjadi member?{" "}
        <Link
          href="/register"
          className="font-semibold text-kaktus-green hover:underline"
        >
          Daftar sekarang
        </Link>
      </div>
    </div>
  );
}
