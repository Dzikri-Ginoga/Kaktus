"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCodeButton({
  code,
  label = "Salin",
}: {
  code: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex items-center gap-1 rounded-lg border border-kaktus-border bg-kaktus-surface-alt px-2.5 py-1 text-[11px] font-medium text-kaktus-text transition-colors hover:border-kaktus-green/60 hover:text-kaktus-green"
      aria-label={`Salin kode ${code}`}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-kaktus-green" />
          Tersalin
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          {label}
        </>
      )}
    </button>
  );
}
