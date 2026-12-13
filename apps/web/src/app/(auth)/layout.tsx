import React from "react";
import { AppHeader } from "@/components/shared/AppHeader";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-kaktus-bg">
      <AppHeader rightLabel="Beranda" rightHref="/" />
      <main className="mx-auto w-full max-w-[480px] flex-1 px-6 py-6 md:px-8 md:py-10">
        {children}
      </main>
    </div>
  );
}
