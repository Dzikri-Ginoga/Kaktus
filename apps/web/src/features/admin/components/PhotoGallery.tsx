"use client";

import { useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PhotoGallery({
  photos,
}: {
  photos: Array<{ reportId: string; beforeUrl?: string; afterUrl?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);

  const items = photos.flatMap((p) => [
    ...(p.beforeUrl
      ? [{ reportId: p.reportId, type: "before" as const, url: p.beforeUrl }]
      : []),
    ...(p.afterUrl
      ? [{ reportId: p.reportId, type: "after" as const, url: p.afterUrl }]
      : []),
  ]);

  if (!items.length) return <p className="text-xs text-kaktus-muted">—</p>;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setCurrent(0);
          setOpen(true);
        }}
      >
        {items.length} foto
      </Button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="relative w-full max-w-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={items[current].url}
              alt={`Photo ${current + 1}`}
              className="w-full rounded-lg"
            />
            <span className="absolute bottom-3 left-3 text-xs text-white bg-black/50 px-2 py-1 rounded">
              {current + 1} / {items.length}
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="absolute top-3 right-3 text-white hover:bg-white/20"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </Button>
            {current > 0 && (
              <Button
                size="icon"
                variant="ghost"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/20"
                onClick={() => setCurrent(current - 1)}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            )}
            {current < items.length - 1 && (
              <Button
                size="icon"
                variant="ghost"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/20"
                onClick={() => setCurrent(current + 1)}
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
