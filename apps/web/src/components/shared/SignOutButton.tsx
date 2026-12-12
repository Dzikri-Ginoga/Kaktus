"use client";

import React, { useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface SignOutButtonProps {
  callbackUrl: string;
  label?: string;
  className?: string;
}

export function SignOutButton({
  callbackUrl,
  label = "Keluar",
  className,
}: SignOutButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleSignOut = async () => {
    setLoading(true);
    await signOut({ callbackUrl });
  };

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleSignOut}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[10px] border border-kaktus-border px-3 py-2 text-xs font-medium text-kaktus-muted transition-colors hover:border-kaktus-danger/40 hover:bg-kaktus-danger-dark/40 hover:text-kaktus-danger disabled:opacity-50",
        className,
      )}
    >
      <LogOut className="h-3.5 w-3.5" />
      <span>{loading ? "Keluar..." : label}</span>
    </button>
  );
}
