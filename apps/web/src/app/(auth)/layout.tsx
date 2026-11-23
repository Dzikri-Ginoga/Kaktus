import React from "react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/10">
      <div className="w-full max-w-sm border rounded-lg p-6 bg-background shadow-sm">
        {children}
      </div>
    </div>
  );
}
