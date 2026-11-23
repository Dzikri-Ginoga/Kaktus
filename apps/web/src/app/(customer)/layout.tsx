import React from "react";
import { BottomNav } from "@/components/shared/BottomNav";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-muted/20 flex justify-center">
      <div className="w-full max-w-[390px] min-h-screen bg-background border-x flex flex-col relative pb-20 shadow-sm">
        {/* Mobile Viewport Container (Target 390px) */}
        <main className="flex-1">{children}</main>
        <BottomNav />
      </div>
    </div>
  );
}
