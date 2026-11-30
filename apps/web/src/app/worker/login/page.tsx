"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { loginAction } from "@/features/auth/actions/auth-actions";

export default function WorkerLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    const result = await loginAction({ identifier, password });
    if (!result.success) {
      setError(result.error);
      setLoading(false);
      return;
    }
    if (result.role !== "WORKER") {
      setError("Akun ini bukan akun worker.");
      setLoading(false);
      return;
    }
    router.push("/worker");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen flex-col justify-center px-6 py-10">
      <div className="mb-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-kaktus-green-dark text-kaktus-green">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Kaktus Staff
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">Masuk worker</h1>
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
          <Input
            id="password"
            type="password"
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
        Bukan staff?{" "}
        <Link
          href="/login"
          className="font-semibold text-kaktus-green hover:underline"
        >
          Login pelanggan
        </Link>
      </p>
    </div>
  );
}
