import React from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { AdminMobileNav, AdminSidebar } from "@/components/shared/AdminSidebar";
import { auth } from "@/lib/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.role !== Role.ADMIN) redirect("/");

  return (
    <div className="min-h-screen flex overflow-x-hidden bg-kaktus-bg text-kaktus-text">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 max-w-[1440px]">
        <AdminMobileNav />
        <main className="p-6 md:p-8 flex-1">{children}</main>
      </div>
    </div>
  );
}
