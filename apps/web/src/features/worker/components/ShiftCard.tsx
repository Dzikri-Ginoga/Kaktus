"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatJakartaTime } from "@/lib/time";
import type { WorkerShift, Room } from "@prisma/client";

export function ShiftCard({
  shift,
}: {
  shift: WorkerShift & { room: Room | null };
}) {
  const room = shift.room;
  return (
    <Card className="border-kaktus-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">
          {shift.shiftName}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-kaktus-muted">
          {room?.name ?? "Patroli umum"}
          {room?.areaFloor && <span> • {room.areaFloor}</span>}
        </p>
        <p className="text-xs font-mono text-kaktus-text">
          {formatJakartaTime(shift.startsAt)} –{" "}
          {formatJakartaTime(shift.endsAt)}
        </p>
        {shift.notes && (
          <p className="text-xs text-kaktus-muted italic">{shift.notes}</p>
        )}
      </CardContent>
    </Card>
  );
}
