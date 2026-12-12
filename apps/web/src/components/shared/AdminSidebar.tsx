"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { SignOutButton } from "@/components/shared/SignOutButton";

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ label: string; href: string }>;
}> = [
  {
    title: "Operasional",
    items: [
      { label: "Ringkasan", href: "/admin" },
      { label: "Reservasi", href: "/admin/reservasi" },
      { label: "Catat Transaksi F&B", href: "/admin/kasir" },
      { label: "Transaksi", href: "/admin/transaksi" },
      { label: "Denah", href: "/admin/denah" },
    ],
  },
  {
    title: "Katalog & Ruangan",
    items: [
      { label: "Ruangan & Add-on", href: "/admin/ruangan" },
      { label: "Menu & Paket F&B", href: "/admin/menu" },
    ],
  },
  {
    title: "Tim & Monitoring",
    items: [
      { label: "Jadwal Worker", href: "/admin/jadwal" },
      { label: "Laporan Monitoring", href: "/admin/monitoring" },
      { label: "Worker", href: "/admin/worker" },
    ],
  },
  {
    title: "Pelanggan & Analitik",
    items: [
      { label: "Member", href: "/admin/member" },
      { label: "Ulasan", href: "/admin/ulasan" },
      { label: "Rekomendasi Voucher", href: "/admin/voucher-recommendations" },
      { label: "Analytics", href: "/admin/analytics" },
    ],
  },
  {
    title: "Sistem",
    items: [{ label: "Pengaturan", href: "/admin/pengaturan" }],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function AdminSidebar() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[228px] shrink-0 overflow-y-auto border-r border-kaktus-border bg-kaktus-bg p-5 lg:flex lg:flex-col lg:gap-5">
      <div>
        <Link href="/admin" className="inline-flex">
          <KaktusLogo compact />
        </Link>
        <p className="mt-2.5 text-[11px] font-medium tracking-[1px] text-kaktus-muted uppercase">
          ADMIN OPERASIONAL
        </p>
      </div>

      <nav className="flex flex-1 flex-col gap-4" aria-label="Menu admin">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[1.2px] text-kaktus-muted/80">
              {group.title}
            </p>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center rounded-[10px] px-3 py-2 text-xs font-medium transition-colors",
                      active
                        ? "bg-kaktus-green-dark text-kaktus-green font-semibold"
                        : "text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface",
                    )}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-kaktus-border pt-3">
        <SignOutButton callbackUrl="/login" className="w-full" />
      </div>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const currentItem =
    ALL_NAV_ITEMS.find((item) => isActive(item.href)) ?? ALL_NAV_ITEMS[0];

  return (
    <div className="sticky top-0 z-30 border-b border-kaktus-border bg-kaktus-bg/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label={
              drawerOpen ? "Tutup menu navigasi" : "Buka menu navigasi"
            }
            aria-expanded={drawerOpen}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-kaktus-border bg-kaktus-surface text-kaktus-text hover:border-kaktus-green/50"
          >
            {drawerOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
          <Link
            href="/admin"
            aria-label="Kaktus Coffee Place Admin"
            className="inline-flex shrink-0"
          >
            <KaktusLogo compact />
          </Link>
          <span className="truncate text-xs font-medium text-kaktus-muted">
            · {currentItem.label}
          </span>
        </div>
        <SignOutButton
          callbackUrl="/login"
          className="shrink-0 px-2.5 py-1.5"
        />
      </div>

      {drawerOpen && (
        <nav
          aria-label="Menu navigasi admin"
          className="mt-3 max-h-[70vh] space-y-4 overflow-y-auto rounded-xl border border-kaktus-border bg-kaktus-surface p-3"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-[1.2px] text-kaktus-muted">
                {group.title}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                        active
                          ? "bg-kaktus-green-dark text-kaktus-green font-semibold"
                          : "bg-kaktus-bg/60 text-kaktus-muted hover:text-kaktus-text",
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}
