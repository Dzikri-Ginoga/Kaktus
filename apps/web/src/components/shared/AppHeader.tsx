import React from "react";
import Link from "next/link";

interface AppHeaderProps {
  brandLabel?: string;
  rightLabel?: string;
  rightHref?: string;
}

export function AppHeader({
  brandLabel = "KAKTUS COFFEE",
  rightLabel = "Login / Register",
  rightHref = "/login",
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-kaktus-border/60 bg-kaktus-bg/95 backdrop-blur px-6 py-4 flex items-center justify-between">
      <Link
        href="/"
        className="text-xs font-normal tracking-[1px] text-kaktus-muted hover:text-kaktus-text transition-colors"
      >
        {brandLabel}
      </Link>
      {rightHref ? (
        <Link
          href={rightHref}
          className="text-xs font-semibold text-kaktus-green hover:underline"
        >
          {rightLabel}
        </Link>
      ) : (
        <span className="text-xs font-medium text-kaktus-muted">
          {rightLabel}
        </span>
      )}
    </header>
  );
}
