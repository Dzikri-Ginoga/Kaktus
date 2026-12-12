import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { KaktusLogo } from "@/components/shared/KaktusLogo";
import { SignOutButton } from "@/components/shared/SignOutButton";
import {
  WorkerNavDesktop,
  WorkerNavMobile,
} from "@/features/worker/components/WorkerNav";

export default async function WorkerProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/worker/login");
  if (session.user.role !== Role.WORKER)
    redirect(session.user.role === Role.ADMIN ? "/admin" : "/");
  const activeWorker = await db.user.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, role: true },
  });
  if (
    !activeWorker ||
    !activeWorker.isActive ||
    activeWorker.role !== Role.WORKER
  ) {
    redirect("/worker/login");
  }

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-kaktus-border bg-kaktus-bg/95 px-5 py-3.5 backdrop-blur md:px-8 xl:px-12">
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
