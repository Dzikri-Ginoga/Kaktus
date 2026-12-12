import React from "react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import {
  getBookableRoomsAndAddons,
  getBookedDateCountsForMonth,
  getBookedSlotsForDate,
} from "@/features/booking/queries/booking-queries";
import { BookingWizard } from "@/features/booking/components/BookingWizard";
import { getHoldDurationMinutes } from "@/lib/system-settings";

export const dynamic = "force-dynamic";

function getTodayJakartaString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function ReservasiPage() {
  const session = await auth();
  const todayStr = getTodayJakartaString();

  const [
    { rooms, addons, roomConfigurations },
    initialBookedSlots,
    initialMonthBookedDates,
    holdDurationMinutes,
  ] = await Promise.all([
    getBookableRoomsAndAddons(),
    getBookedSlotsForDate(todayStr),
    getBookedDateCountsForMonth(todayStr.slice(0, 7)),
    getHoldDurationMinutes(),
  ]);

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />
      <BookingWizard
        rooms={rooms}
        addons={addons}
        roomConfigurations={roomConfigurations}
        initialDate={todayStr}
        initialBookedSlots={initialBookedSlots}
        initialMonthBookedDates={initialMonthBookedDates}
        holdDurationMinutes={holdDurationMinutes}
        currentUser={session?.user ?? null}
      />
    </div>
  );
}
