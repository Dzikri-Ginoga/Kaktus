import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function KaktusLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      role="img"
      aria-label="Kaktus Coffee Place"
      className={cn(
        "inline-flex items-center gap-2.5 text-[#064b37]",
        className,
      )}
    >
      <span
        className={cn(
          "relative block shrink-0 overflow-hidden rounded-sm",
          compact
            ? "h-12 w-[96px] md:h-14 md:w-[112px]"
            : "h-16 w-[128px] md:h-20 md:w-[160px]",
        )}
      >
        <Image
          src="/images/logo/logo%20kaktus.png?v=3"
          alt="Kaktus Coffee Place"
          fill
          sizes={compact ? "112px" : "160px"}
          unoptimized
          className="object-contain mix-blend-screen"
          priority
        />
      </span>
    </span>
  );
}
