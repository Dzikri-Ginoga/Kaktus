"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clock3, Coffee, Home, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { KaktusLogo } from "@/components/shared/KaktusLogo";

interface AppHeaderProps {
  brandLabel?: string;
  rightLabel?: string;
  rightHref?: string;
}

const NAV_ITEMS = [
  { label: "Beranda", href: "/", icon: Home },
  { label: "Menu", href: "/menu", icon: Coffee },
  { label: "Reservasi", href: "/reservasi", icon: CalendarDays },
  { label: "Riwayat", href: "/riwayat", icon: Clock3 },
  { label: "Profil", href: "/profil", icon: UserRound },
];

export function AppHeader({
  brandLabel = "KAKTUS COFFEE",
  rightLabel = "Login / Register",
  rightHref = "/login",
}: AppHeaderProps) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-kaktus-border/60 bg-kaktus-bg/95 px-6 py-4 backdrop-blur md:px-4 md:py-3 xl:px-12 xl:py-4">
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-3 xl:gap-6">
        <Link
          href="/"
          aria-label={brandLabel}
          className="flex min-w-0 items-center transition-colors hover:opacity-85"
        >
          <KaktusLogo compact />
        </Link>
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center justify-center gap-0 md:flex md:gap-0.5 xl:gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center justify-center gap-1 rounded-lg px-1.5 text-[10px] font-medium transition-colors md:gap-1 md:px-2 md:text-[11px] xl:gap-2 xl:rounded-xl xl:px-3 xl:text-xs",
                  isActive
                    ? "bg-kaktus-green-dark text-kaktus-green"
                    : "text-kaktus-muted hover:bg-kaktus-surface hover:text-kaktus-text",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        {rightHref ? (
          <Link
            href={rightHref}
            title={rightLabel}
            className="ml-auto max-w-[112px] truncate text-right text-xs font-semibold text-kaktus-green hover:underline md:max-w-[132px] xl:max-w-[220px]"
          >
            {rightLabel}
          </Link>
        ) : (
          <span
            title={rightLabel}
            className="ml-auto max-w-[112px] truncate text-right text-xs font-medium text-kaktus-muted md:max-w-[132px] xl:max-w-[220px]"
          >
            {rightLabel}
          </span>
        )}
      </div>
    </header>
  );
}
