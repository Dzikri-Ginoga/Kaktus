"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface BackButtonProps {
  label?: string;
  onClick?: () => void;
}

export function BackButton({ label = "Kembali", onClick }: BackButtonProps) {
  const router = useRouter();

  const handleClick = () => {
    if (onClick) {
      onClick();
    } else {
      router.back();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center gap-3 text-xs font-medium text-kaktus-muted hover:text-kaktus-text transition-colors group"
    >
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-kaktus-border bg-kaktus-surface group-hover:bg-kaktus-surface-hover transition-colors">
        <ArrowLeft className="h-4 w-4 text-kaktus-text" />
      </span>
      <span>{label}</span>
    </button>
  );
}
