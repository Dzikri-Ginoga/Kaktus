"use client";

import { useState } from "react";
import Link from "next/link";
import { Role } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { PasswordInput } from "@/components/shared/PasswordInput";
import { Input, Label } from "@/components/ui/input";
import { loginAction } from "@/features/auth/actions/auth-actions";

export default function WorkerLoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const callbackUrl = new URLSearchParams(window.location.search).get(
        "callbackUrl",
      );
      const result = await loginAction({
        identifier,
        password,
        expectedRole: Role.WORKER,
        callbackUrl,
      });
      if (!result.success) {
        setError(result.error);
        setLoading(false);
        return;
      }
      window.location.assign(result.redirectTo);
    } catch {
      setError("Gagal masuk. Silakan coba lagi.");
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col justify-center px-6 py-10">
      <div className="mb-8">
        <KaktusLogo compact />
        <h1 className="mt-4 font-serif text-3xl font-semibold">Masuk worker</h1>
        <p className="mt-2 text-xs leading-relaxed text-kaktus-muted">
          Gunakan akun staff untuk mengakses jadwal, scan ruangan, dan checklist
          monitoring.
        </p>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
          {error}
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Nomor HP atau email *</Label>
          <Input
            id="identifier"
            required
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="0812... atau email staff"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Kata sandi *</Label>
          <PasswordInput
            id="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Memproses...
            </>
          ) : (
            "Masuk sebagai worker"
          )}
        </Button>
      </form>
      <p className="mt-6 text-center text-xs text-kaktus-muted">
        Bukan akun worker?{" "}
        <Link
          href="/login"
          className="font-semibold text-kaktus-green hover:underline"
        >
          Login Admin / Member
        </Link>
      </p>
    </div>
  );
}
