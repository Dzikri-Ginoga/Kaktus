import React from "react";

export default function WorkerRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707]">
      <div className="w-full min-h-screen bg-kaktus-bg flex flex-col relative overflow-x-hidden">
        {children}
      </div>
    </div>
  );
}
