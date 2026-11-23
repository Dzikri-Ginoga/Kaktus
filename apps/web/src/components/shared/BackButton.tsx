import React from "react";

interface BackButtonProps {
  label?: string;
  onClick?: () => void;
}

export function BackButton({ label = "Kembali", onClick }: BackButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <span>&larr;</span>
      <span>{label}</span>
    </button>
  );
}
