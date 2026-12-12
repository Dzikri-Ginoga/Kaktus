import React from "react";
import { BottomNav } from "@/components/shared/BottomNav";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707]">
      <div className="kaktus-botanical relative min-h-screen w-full overflow-x-hidden bg-kaktus-bg">
        <div className="relative z-10 flex min-h-screen flex-col pb-24 md:pb-0">
          <main className="flex-1">{children}</main>
          <BottomNav />
        </div>
      </div>
    </div>
  );
}
