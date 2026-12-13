import React from "react";
import { BottomNav } from "@/components/shared/BottomNav";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-kaktus-bg pb-24 md:pb-0">
      <main className="flex-1">{children}</main>
      <BottomNav />
    </div>
  );
}
