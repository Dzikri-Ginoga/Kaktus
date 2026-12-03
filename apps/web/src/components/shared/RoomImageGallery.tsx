"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface RoomImageGalleryProps {
  title: string;
  subtitle?: string | null;
  images: string[];
  compact?: boolean;
  className?: string;
}

export function RoomImageGallery({
  title,
  subtitle,
  images,
  compact = false,
  className,
}: RoomImageGalleryProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowLeft") {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : prev));
      }
      if (e.key === "ArrowRight") {
        setActiveIndex((prev) => (prev < images.length - 1 ? prev + 1 : prev));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, images.length]);

  if (images.length === 0) return null;

  const openAt = (index: number) => {
    setActiveIndex(index);
    setOpen(true);
  };

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-serif text-sm font-semibold text-kaktus-text truncate">
            {title}
          </p>
          {subtitle && (
            <p className="text-[11px] text-kaktus-muted truncate">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => openAt(0)}
          className="inline-flex items-center gap-1 rounded-full bg-kaktus-green-dark px-2.5 py-1 text-[10px] font-semibold text-kaktus-green shrink-0 hover:opacity-90 transition-opacity"
        >
          <Images className="h-3 w-3" />
          {images.length} foto
        </button>
      </div>

      {/* Cover image */}
      {!compact && (
        <button
          type="button"
          onClick={() => openAt(0)}
          className="group relative block w-full overflow-hidden rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={encodeURI(images[0])}
            alt={`${title} - Foto 1`}
            className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white">
            Ketuk untuk perbesar
          </span>
        </button>
      )}

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((src, idx) => (
            <button
              key={src}
              type="button"
              onClick={() => openAt(idx)}
              className={cn(
                "relative shrink-0 overflow-hidden rounded-[10px] border border-kaktus-border hover:border-kaktus-green/70 transition-colors",
                compact ? "h-14 w-16" : "h-16 w-20",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={encodeURI(src)}
                alt={`${title} - Foto ${idx + 1}`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <div className="min-w-0">
                <p className="font-serif text-base font-semibold truncate">
                  {title}
                </p>
                <p className="text-xs text-white/70">
                  Foto {activeIndex + 1} dari {images.length}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-white hover:bg-white/20"
                onClick={() => setOpen(false)}
                aria-label="Tutup galeri"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="relative overflow-hidden rounded-[16px] bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={encodeURI(images[activeIndex])}
                alt={`${title} - Foto ${activeIndex + 1}`}
                className="max-h-[70vh] w-full object-contain"
              />

              {activeIndex > 0 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/75"
                  onClick={() => setActiveIndex((i) => i - 1)}
                  aria-label="Foto sebelumnya"
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
              )}

              {activeIndex < images.length - 1 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/75"
                  onClick={() => setActiveIndex((i) => i + 1)}
                  aria-label="Foto berikutnya"
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex justify-center gap-2 overflow-x-auto py-1">
                {images.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      "h-12 w-14 shrink-0 overflow-hidden rounded-[8px] border-2 transition-all",
                      idx === activeIndex
                        ? "border-kaktus-green opacity-100"
                        : "border-transparent opacity-55 hover:opacity-85",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={encodeURI(src)}
                      alt={`${title} - Thumbnail ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
