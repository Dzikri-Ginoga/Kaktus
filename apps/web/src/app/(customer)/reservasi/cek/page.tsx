import React from "react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { CekReservasiForm } from "@/features/booking/components/CekReservasiForm";

export const dynamic = "force-dynamic";

export default async function CekReservasiPage() {
  const session = await auth();

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />
      <CekReservasiForm />
    </div>
  );
}
