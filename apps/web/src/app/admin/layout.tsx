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
    <div className="min-h-screen overflow-x-hidden bg-kaktus-bg text-kaktus-text lg:pl-[228px]">
      <AdminSidebar />
      <div className="mx-auto flex min-h-screen max-w-[1440px] min-w-0 flex-col">
        <AdminMobileNav />
        <main className="flex-1 p-4 md:p-6 xl:p-8">{children}</main>
      </div>
    </div>
  );
}
