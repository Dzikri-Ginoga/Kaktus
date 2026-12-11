"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Star, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea, Label } from "@/components/ui/input";
import { createReviewAction } from "@/features/history/actions/create-review";
import { cn } from "@/lib/utils";

interface ReviewFormProps {
  menuName?: string;
}

export function ReviewForm({ menuName }: ReviewFormProps) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (rating < 1) {
      setError("Pilih rating minimal 1 bintang.");
      return;
    }

    setIsSubmitting(true);
    const res = await createReviewAction({ rating, comment, menuName });
    if (!res.success) {
      setError(res.error);
      setIsSubmitting(false);
      return;
    }

    setSuccess(true);
    setRating(0);
    setComment("");
    setIsSubmitting(false);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="space-y-1.5">
        <Label>Beri Rating *</Label>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="p-1.5 rounded-[10px] bg-kaktus-surface border border-kaktus-border hover:bg-kaktus-surface-hover transition-colors"
              aria-label={`Beri ${star} bintang`}
            >
              <Star
                className={cn(
                  "h-5 w-5",
                  star <= rating
                    ? "fill-kaktus-amber text-kaktus-amber"
                    : "text-kaktus-muted",
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reviewComment">Ulasan Anda *</Label>
        <Textarea
          id="reviewComment"
          required
          maxLength={300}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Ceritakan pengalaman rasa atau suasana..."
        />
      </div>

      {error && (
        <div className="rounded-[12px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-[12px] border border-kaktus-green/30 bg-kaktus-green-dark p-3 text-xs text-kaktus-green">
          Terima kasih! Ulasan Anda sudah terkirim.
        </div>
      )}

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Mengirim...
          </>
        ) : (
          "Kirim Ulasan"
        )}
      </Button>
    </form>
  );
}
