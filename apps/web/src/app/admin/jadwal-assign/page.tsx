import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ShiftCalendar } from "@/features/admin/components/ShiftCalendar";

export default async function ShiftAssignPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");

  const [workers, rooms] = await Promise.all([
    db.user.findMany({
      where: { role: "WORKER", isActive: true },
      select: {
        id: true,
        name: true,
        role: true,
        isActive: true,
        phone: true,
        email: true,
        passwordHash: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.room.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Manajemen Jadwal
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">
          Penjadwalan Worker
        </h1>
        <p className="mt-1 text-xs text-kaktus-muted">
          Kalender visual untuk assign shift ke worker
        </p>
      </header>

      <ShiftCalendar workers={workers} rooms={rooms} />
    </div>
  );
}
