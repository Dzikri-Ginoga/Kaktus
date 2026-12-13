"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ClipboardCheck, Home, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";

const WORKER_NAV_ITEMS = [
  { href: "/worker", label: "Beranda", icon: Home },
  { href: "/worker/jadwal", label: "Jadwal", icon: CalendarDays },
  { href: "/worker/scan", label: "Scan", icon: ScanLine },
  { href: "/worker/monitoring", label: "Laporan", icon: ClipboardCheck },
] as const;

function isWorkerNavActive(pathname: string, href: string) {
  if (href === "/worker") return pathname === "/worker";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function WorkerNavDesktop() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi worker"
      className="hidden items-center gap-1 md:flex"
    >
      {WORKER_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isWorkerNavActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              active
                ? "bg-kaktus-green-dark text-kaktus-green"
                : "text-kaktus-muted hover:bg-kaktus-surface hover:text-kaktus-text",
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function WorkerNavMobile() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi bawah worker"
      className="fixed bottom-0 left-0 right-0 z-30 flex w-full justify-around border-t border-kaktus-border bg-kaktus-bg/95 px-2 py-2.5 backdrop-blur md:hidden"
    >
      {WORKER_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isWorkerNavActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium transition-colors",
              active
                ? "text-kaktus-green"
                : "text-kaktus-muted hover:text-kaktus-text",
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
