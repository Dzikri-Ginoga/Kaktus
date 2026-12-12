"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { SignOutButton } from "@/components/shared/SignOutButton";

const PRIMARY_NAV = [
  { num: "01", label: "Ringkasan", href: "/admin" },
  { num: "02", label: "Reservasi", href: "/admin/reservasi" },
  { num: "03", label: "Kasir POS", href: "/admin/kasir" },
  { num: "04", label: "Denah", href: "/admin/denah" },
  { num: "05", label: "Member", href: "/admin/member" },
  { num: "06", label: "Ruangan & Add-on", href: "/admin/ruangan" },
  { num: "07", label: "Jadwal Worker", href: "/admin/jadwal" },
  { num: "08", label: "Laporan Monitoring", href: "/admin/monitoring" },
];

const SECONDARY_NAV = [
  { num: "09", label: "Worker", href: "/admin/worker" },
  { num: "10", label: "Pengaturan", href: "/admin/pengaturan" },
];

const EXTRA_NAV = [
  { label: "Menu & Paket F&B", href: "/admin/menu" },
  { label: "Transaksi", href: "/admin/transaksi" },
  { label: "Analytics", href: "/admin/analytics" },
  { label: "Ulasan", href: "/admin/ulasan" },
  { label: "Rekomendasi Voucher", href: "/admin/voucher-recommendations" },
];

export function AdminSidebar() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[228px] shrink-0 overflow-y-auto border-r border-kaktus-border bg-kaktus-bg p-6 lg:flex lg:flex-col lg:gap-6">
      <div>
        <Link href="/admin" className="inline-flex">
          <KaktusLogo compact />
        </Link>
        <p className="mt-3 text-[11px] font-medium tracking-[1px] text-kaktus-muted uppercase">
          ADMIN OPERASIONAL
        </p>
      </div>

      <nav className="flex flex-col gap-1.5 flex-1">
        {PRIMARY_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-xs font-medium transition-colors",
              isActive(item.href)
                ? "bg-kaktus-green-dark text-kaktus-green font-semibold"
                : "text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface",
            )}
          >
            <span className="font-mono text-[11px] opacity-70">{item.num}</span>
            <span>{item.label}</span>
          </Link>
        ))}

        <div className="my-3 border-t border-kaktus-border pt-3">
          <div className="px-3 mb-2">
            <p className="text-xs font-semibold text-kaktus-text">
              Kaktus Operations
            </p>
            <p className="text-[11px] text-kaktus-muted">Admin · Akses penuh</p>
          </div>
          <div className="flex flex-col gap-1.5">
            {SECONDARY_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-xs font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-kaktus-green-dark text-kaktus-green font-semibold"
                    : "text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface",
                )}
              >
                <span className="font-mono text-[11px] opacity-70">
                  {item.num}
                </span>
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="border-t border-kaktus-border pt-3 flex flex-col gap-1.5">
          {EXTRA_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center rounded-[10px] px-3 py-2 text-xs font-medium transition-colors",
                isActive(item.href)
                  ? "bg-kaktus-green-dark text-kaktus-green font-semibold"
                  : "text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface",
              )}
            >
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>

      <div className="border-t border-kaktus-border pt-3">
        <SignOutButton callbackUrl="/login" className="w-full" />
      </div>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
  const items = [...PRIMARY_NAV, ...SECONDARY_NAV, ...EXTRA_NAV];

  return (
    <div className="border-b border-kaktus-border bg-kaktus-bg px-4 py-3 lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/admin"
          aria-label="Kaktus Coffee Place Admin"
          className="inline-flex"
        >
          <KaktusLogo compact />
        </Link>
        <SignOutButton callbackUrl="/login" className="px-2.5 py-1.5" />
      </div>
      <nav className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium",
              isActive(item.href)
                ? "bg-kaktus-green-dark text-kaktus-green"
                : "bg-kaktus-surface text-kaktus-muted",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
