import React from "react";
import { Role } from "@prisma/client";
import { AdminMobileNav, AdminSidebar } from "@/components/shared/AdminSidebar";
import { requirePageRole } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageRole([Role.ADMIN], "/login");

  return (
    <div className="min-h-screen overflow-x-hidden bg-kaktus-bg text-kaktus-text lg:pl-[248px]">
      <AdminSidebar />
      <div className="mx-auto flex min-h-screen max-w-[1440px] min-w-0 flex-col">
        <AdminMobileNav />
        <main className="flex-1 p-4 md:p-6 xl:p-8">{children}</main>
      </div>
    </div>
  );
}
