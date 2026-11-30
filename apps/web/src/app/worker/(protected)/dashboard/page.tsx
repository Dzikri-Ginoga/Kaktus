import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getWorkerShiftsUpcoming } from "@/features/worker/queries/worker-queries";
import { ShiftCard } from "@/features/worker/components/ShiftCard";

export default async function WorkerDashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");

  const shifts = await getWorkerShiftsUpcoming(session.user.id, 7);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Jadwal
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">Shift Saya</h1>
        <p className="mt-1 text-xs text-kaktus-muted">7 hari ke depan</p>
      </header>

      {shifts.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {shifts.map((shift) => (
            <ShiftCard key={shift.id} shift={shift} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-4 text-center">
          <p className="text-sm text-kaktus-muted">
            Belum ada jadwal untuk 7 hari ke depan.
          </p>
        </div>
      )}
    </div>
  );
}
