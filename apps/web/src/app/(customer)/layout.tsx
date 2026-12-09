import React from "react";
import { BottomNav } from "@/components/shared/BottomNav";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707] flex justify-center">
      <div className="kaktus-botanical relative min-h-screen w-full max-w-[390px] overflow-x-hidden border-x border-kaktus-border/60 bg-kaktus-bg md:max-w-none xl:max-w-none xl:border-x-0">
        <div className="relative z-10 flex min-h-screen flex-col pb-24 md:pb-0">
          <main className="flex-1">{children}</main>
          <BottomNav />
        </div>
      </div>
    </div>
  );
}
