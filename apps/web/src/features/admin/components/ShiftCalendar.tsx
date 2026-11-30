"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ShiftAssignModal } from "./ShiftAssignModal";
import type { User, Room } from "@prisma/client";

export function ShiftCalendar({
  workers,
  rooms,
}: {
  workers: User[];
  rooms: Room[];
}) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [modal, setModal] = useState(false);

  const daysInMonth = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth() + 1,
    0,
  ).getDate();
  const firstDay = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    1,
  ).getDay();

  const cells = [
    ...Array(firstDay).fill(null),
    ...Array(daysInMonth)
      .fill(0)
      .map((_, i) => i + 1),
  ];

  const monthName = selectedDate.toLocaleString("id-ID", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold">{monthName}</h2>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setSelectedDate(
                new Date(
                  selectedDate.getFullYear(),
                  selectedDate.getMonth() - 1,
                ),
              )
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setSelectedDate(
                new Date(
                  selectedDate.getFullYear(),
                  selectedDate.getMonth() + 1,
                ),
              )
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
          <div key={d} className="text-xs font-semibold text-center p-2">
            {d}
          </div>
        ))}
        {cells.map((day, i) => (
          <Card
            key={i}
            className={`p-2 text-center cursor-pointer transition-colors ${
              day
                ? "hover:bg-kaktus-green/10 border-kaktus-border"
                : "bg-kaktus-surface-alt cursor-default"
            }`}
            onClick={() => {
              if (day) {
                setSelectedDate(
                  new Date(
                    selectedDate.getFullYear(),
                    selectedDate.getMonth(),
                    day,
                  ),
                );
                setModal(true);
              }
            }}
          >
            {day}
          </Card>
        ))}
      </div>

      {modal && (
        <ShiftAssignModal
          workers={workers}
          rooms={rooms}
          date={selectedDate}
          onClose={() => setModal(false)}
        />
      )}
    </div>
  );
}
