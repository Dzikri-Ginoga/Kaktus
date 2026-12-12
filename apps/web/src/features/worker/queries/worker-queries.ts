import { db } from "@/lib/db";

export async function getWorkerShiftsUpcoming(workerId: string, daysAhead = 7) {
  const now = new Date();
  const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  return db.workerShift.findMany({
    where: {
      workerId,
      startsAt: { gte: now, lt: future },
    },
    include: {
      room: true,
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function getWorkerData(workerId: string, daysAhead = 7) {
  const now = new Date();
  const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  const [worker, shifts, reports] = await Promise.all([
    db.user.findUnique({
      where: { id: workerId },
      select: { id: true, name: true, role: true },
    }),
    db.workerShift.findMany({
      where: {
        workerId,
        endsAt: { gte: now },
        startsAt: { lt: future },
      },
      include: { room: true },
      orderBy: { startsAt: "asc" },
      take: 30,
    }),
    db.monitoringReport.findMany({
      where: { workerId },
      include: { room: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);
  return { worker, shifts, reports };
}
