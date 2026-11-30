import React from "react";
import { AppHeader } from "@/components/shared/AppHeader";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707] flex justify-center">
      <div className="w-full max-w-[390px] min-h-screen bg-kaktus-bg border-x border-kaktus-border/60 flex flex-col overflow-x-hidden">
        <AppHeader rightLabel="Beranda" rightHref="/" />
        <main className="flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
