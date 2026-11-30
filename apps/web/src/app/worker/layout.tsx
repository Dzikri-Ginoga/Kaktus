import React from "react";

export default function WorkerRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707] flex justify-center">
      <div className="w-full max-w-[390px] min-h-screen bg-kaktus-bg border-x border-kaktus-border/60 flex flex-col relative overflow-x-hidden">
        {children}
      </div>
    </div>
  );
}
