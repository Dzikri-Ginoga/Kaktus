"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface HoldCountdownProps {
  holdExpiresAt: string;
}

export function HoldCountdown({ holdExpiresAt }: HoldCountdownProps) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const diff = Math.floor(
      (new Date(holdExpiresAt).getTime() - Date.now()) / 1000,
    );
    return Math.max(0, diff);
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.floor(
        (new Date(holdExpiresAt).getTime() - Date.now()) / 1000,
      );
      const next = Math.max(0, diff);
      setSecondsLeft(next);
      if (next === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [holdExpiresAt, router]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <span className="font-serif text-[48px] font-semibold leading-none tracking-tight text-kaktus-text tabular-nums">
      {mins}:{secs}
    </span>
  );
}
