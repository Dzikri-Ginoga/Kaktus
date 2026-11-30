import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";

export default async function WorkerProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/worker/login");
  if (session.user.role !== Role.WORKER)
    redirect(session.user.role === Role.ADMIN ? "/admin" : "/");

  return (
    <div className="flex min-h-screen flex-col pb-20">
      <header className="sticky top-0 z-30 border-b border-kaktus-border bg-kaktus-bg/95 px-5 py-4 backdrop-blur">
        <Link href="/worker" className="font-serif text-lg font-semibold">
          KAKTUS <span className="text-kaktus-green">STAFF</span>
        </Link>
        <p className="mt-1 text-[11px] text-kaktus-muted">Area kerja worker</p>
      </header>
      <main className="flex-1 px-4 py-5">{children}</main>
      <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-[390px] -translate-x-1/2 justify-around border-t border-kaktus-border bg-kaktus-bg/95 px-2 py-3 backdrop-blur">
        <WorkerNavLink href="/worker" label="Beranda" />
        <WorkerNavLink href="/worker/jadwal" label="Jadwal" />
        <WorkerNavLink href="/worker/scan" label="Scan" />
        <WorkerNavLink href="/worker/monitoring" label="Laporan" />
      </nav>
    </div>
  );
}

function WorkerNavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-lg px-3 py-2 text-xs font-medium text-kaktus-muted hover:bg-kaktus-surface hover:text-kaktus-green"
    >
      {label}
    </Link>
  );
}
