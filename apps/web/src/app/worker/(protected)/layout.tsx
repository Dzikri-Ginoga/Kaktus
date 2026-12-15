import React from "react";
import Link from "next/link";
import { Role } from "@prisma/client";
import { requirePageRole } from "@/lib/auth-guards";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { SignOutButton } from "@/components/shared/SignOutButton";
import {
  WorkerNavDesktop,
  WorkerNavMobile,
} from "@/features/worker/components/WorkerNav";

export const dynamic = "force-dynamic";

export default async function WorkerProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageRole([Role.WORKER], "/worker/login");

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-kaktus-border bg-kaktus-bg/95 px-5 py-3 backdrop-blur md:px-8 xl:px-12">
        <Link
          href="/worker"
          aria-label="Kaktus Coffee Place Worker"
          className="inline-flex shrink-0"
        >
          <KaktusLogo compact />
        </Link>
        <WorkerNavDesktop />
        <SignOutButton callbackUrl="/worker/login" />
      </header>
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 md:px-8 md:py-8 xl:px-12">
        {children}
      </main>
      <WorkerNavMobile />
    </div>
  );
}
