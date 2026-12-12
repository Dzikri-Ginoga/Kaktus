"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BackButton } from "@/components/shared/BackButton";
import { PasswordInput } from "@/components/shared/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { registerAction } from "@/features/auth/actions/register";
import { loginAction } from "@/features/auth/actions/auth-actions";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const res = await registerAction({ name, phone, email, password });
    if (!res.success) {
      setError(res.error);
      setIsLoading(false);
      return;
    }

    const loginRes = await loginAction({ identifier: phone, password });
    if (!loginRes.success) {
      setError(
        "Akun berhasil dibuat, namun gagal masuk otomatis. Silakan masuk melalui halaman login.",
      );
      setIsLoading(false);
      return;
    }
    router.push("/profil");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <BackButton label="Kembali" />

      <div className="space-y-1.5">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
          Daftar member
        </h1>
        <p className="text-xs text-kaktus-muted leading-relaxed">
          Gabung komunitas Kaktus Coffee dan dapatkan poin di setiap reservasi.
        </p>
      </div>

      {error && (
        <div className="rounded-[12px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-3.5 text-xs text-kaktus-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Nama Lengkap *</Label>
          <Input
            id="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Arya Satria"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phone">Nomor WhatsApp *</Label>
          <Input
            id="phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="08123456789"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email (opsional)</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@domain.com"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Kata Sandi *</Label>
          <PasswordInput
            id="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
          />
        </div>

        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Mendaftarkan...
            </>
          ) : (
            "Buat Akun Member"
          )}
        </Button>
      </form>

      <div className="pt-2 text-center text-xs text-kaktus-muted">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-semibold text-kaktus-green hover:underline"
        >
          Masuk di sini
        </Link>
      </div>
    </div>
  );
}
