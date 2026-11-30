import React from "react";
import { BottomNav } from "@/components/shared/BottomNav";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707] flex justify-center">
      <div className="w-full max-w-[390px] min-h-screen bg-kaktus-bg border-x border-kaktus-border/60 flex flex-col relative overflow-x-hidden pb-24">
        {/* Mobile Viewport Container (Target 390px) */}
        <main className="flex-1">{children}</main>
        <BottomNav />
      </div>
    </div>
  );
}
