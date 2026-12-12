import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { SignOutButton } from "@/components/shared/SignOutButton";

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
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-kaktus-border bg-kaktus-bg/95 px-5 py-4 backdrop-blur md:px-8 xl:px-12">
        <div>
          <Link
            href="/worker"
            aria-label="Kaktus Coffee Place Worker"
            className="inline-flex"
          >
            <KaktusLogo compact />
          </Link>
          <p className="mt-1 text-[11px] text-kaktus-muted">
            Area kerja worker
          </p>
        </div>
        <SignOutButton callbackUrl="/worker/login" />
      </header>
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 md:px-8 md:py-8 xl:px-12">
        {children}
      </main>
      <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-[390px] -translate-x-1/2 justify-around border-t border-kaktus-border bg-kaktus-bg/95 px-2 py-3 backdrop-blur md:hidden">
        <WorkerNavLink href="/worker" label="Beranda" />
        <WorkerNavLink href="/worker/jadwal" label="Jadwal" />
        <WorkerNavLink href="/worker/scan" label="Scan" />
        <WorkerNavLink href="/worker/monitoring" label="Laporan" />
      </nav>
      <nav className="hidden md:flex md:order-first md:sticky md:top-0 md:z-20 md:justify-center md:gap-3 md:border-b md:border-kaktus-border md:bg-kaktus-bg md:px-6 md:py-3">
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
