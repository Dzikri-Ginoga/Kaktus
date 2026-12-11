"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Coffee, Calendar, Clock, User } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Beranda", href: "/", icon: Home },
  { label: "Menu", href: "/menu", icon: Coffee },
  { label: "Reservasi", href: "/reservasi", icon: Calendar },
  { label: "Riwayat", href: "/riwayat", icon: Clock },
  { label: "Profil", href: "/profil", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 h-[72px] border-t border-kaktus-border bg-kaktus-bg/95 backdrop-blur max-w-[390px] mx-auto flex items-center justify-around px-2 md:hidden">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center justify-center gap-1 flex-1 py-2 text-[11px] font-medium transition-colors",
              isActive
                ? "text-kaktus-green"
                : "text-kaktus-muted hover:text-kaktus-text",
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
