import React from "react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { CekReservasiForm } from "@/features/booking/components/CekReservasiForm";

export const dynamic = "force-dynamic";

export default async function CekReservasiPage() {
  const session = await auth();

  return (
    <div className="min-h-[100dvh]">
      <AppHeader
        rightLabel={session?.user?.name ?? "Masuk"}
        rightHref={session?.user ? "/profil" : "/login"}
      />
      <CekReservasiForm />
    </div>
  );
}
