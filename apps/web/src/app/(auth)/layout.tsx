import React from "react";
import { AppHeader } from "@/components/shared/AppHeader";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707]">
      <div className="w-full min-h-screen bg-kaktus-bg flex flex-col overflow-x-hidden">
        <AppHeader rightLabel="Beranda" rightHref="/" />
        <main className="mx-auto w-full max-w-[480px] flex-1 px-6 py-6 md:px-8 md:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
