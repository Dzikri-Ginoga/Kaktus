"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Review = {
  id: string;
  name: string;
  rating: number;
  comment: string;
  item: string | null;
  category: string;
  createdAt: string;
};

type Props = {
  reviews: Review[];
  ratingAverage: number;
  ratingCount: number;
  counts: number[];
};

export function ReviewsPageContent({
  reviews,
  ratingAverage,
  ratingCount,
  counts,
}: Props) {
  const [category, setCategory] = useState("semua");
  const [sort, setSort] = useState("terbaru");
  const [visible, setVisible] = useState(9);
  const [dialog, setDialog] = useState(false);
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const wasDialogOpen = useRef(false);
  useEffect(() => {
    if (dialog) {
      wasDialogOpen.current = true;
      dialogRef.current
        ?.querySelector<HTMLElement>("input:not([tabindex='-1'])")
        ?.focus();
    } else if (wasDialogOpen.current) {
      wasDialogOpen.current = false;
      openButtonRef.current?.focus();
    }
  }, [dialog]);
  const filtered = useMemo(() => {
    const rows = reviews.filter(
      (review) => category === "semua" || review.category === category,
    );
    return rows.sort((a, b) =>
      sort === "terbaru"
        ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : sort === "tinggi"
          ? b.rating - a.rating
          : a.rating - b.rating,
    );
  }, [reviews, category, sort]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setMessage("");
    if (rating < 1) {
      setMessage("Pilih rating 1 sampai 5 bintang.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/ulasan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          rating,
          category: form.get("category"),
          item: form.get("item"),
          comment: form.get("comment"),
          website: form.get("website"),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Ulasan gagal dikirim.");
      formElement.reset();
      setRating(0);
      setMessage(
        "Terima kasih. Ulasan menunggu persetujuan sebelum ditampilkan.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ulasan gagal dikirim.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-[1200px] space-y-7 px-5 py-8 md:px-8">
      <header className="space-y-2">
        <Link
          href="/"
          className="text-sm font-semibold text-kaktus-green hover:underline"
        >
          {" "}
          Beranda
        </Link>
        <h1 className="font-serif text-3xl font-semibold text-kaktus-text md:text-4xl">
          Ulasan pelanggan
        </h1>
        <p className="text-sm text-kaktus-muted">
          Pengalaman pelanggan Kaktus Coffee Place.
        </p>
      </header>
      <section className="grid gap-5 rounded-2xl border border-kaktus-border bg-kaktus-surface/70 p-5 md:grid-cols-[220px_1fr]">
        <div>
          <p className="font-serif text-4xl font-semibold text-kaktus-text">
            {ratingCount ? ratingAverage.toFixed(1).replace(".", ",") : "—"}
            <span className="text-lg text-kaktus-muted"> / 5</span>
          </p>
          <div
            aria-label={`Rating rata-rata ${ratingAverage.toFixed(1)} dari 5`}
            className="mt-2 flex text-kaktus-amber"
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                aria-hidden="true"
                className={cn(
                  "h-4 w-4",
                  star <= Math.round(ratingAverage) && "fill-kaktus-amber",
                )}
              />
            ))}
          </div>
          <p className="mt-2 text-sm text-kaktus-muted">{ratingCount} ulasan</p>
        </div>
        <div className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = counts[star - 1] ?? 0;
            return (
              <div
                key={star}
                className="flex items-center gap-3 text-xs text-kaktus-muted"
              >
                <span className="w-8">{star} bintang</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-kaktus-surface-alt">
                  <div
                    className="h-full rounded-full bg-kaktus-amber"
                    style={{
                      width: `${ratingCount ? (count / ratingCount) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="w-6 text-right">{count}</span>
              </div>
            );
          })}
        </div>
      </section>
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div
            role="tablist"
            aria-label="Filter kategori ulasan"
            className="flex gap-2"
          >
            {[
              ["semua", "Semua"],
              ["menu", "Menu"],
              ["ruangan", "Ruangan"],
            ].map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={category === value}
                onClick={() => {
                  setCategory(value);
                  setVisible(9);
                }}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kaktus-green",
                  category === value
                    ? "border-kaktus-green bg-kaktus-green text-kaktus-green-ink"
                    : "border-kaktus-border text-kaktus-muted hover:text-kaktus-text",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-kaktus-muted">
            Urutkan
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-kaktus-border bg-kaktus-surface px-3 py-2 text-kaktus-text"
            >
              <option value="terbaru">Terbaru</option>
              <option value="tinggi">Rating tertinggi</option>
              <option value="rendah">Rating terendah</option>
            </select>
          </label>
        </div>
        {filtered.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, visible).map((review) => (
              <article
                key={review.id}
                className="space-y-3 rounded-2xl border border-kaktus-border bg-kaktus-surface/70 p-5"
              >
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-kaktus-green">
                      {review.name}
                    </h2>
                    <p className="text-xs text-kaktus-muted">
                      {review.category === "ruangan" ? "Ruangan" : "Menu"}
                      {review.item ? ` · ${review.item}` : ""}
                    </p>
                  </div>
                  <div
                    aria-label={`Rating ${review.rating} dari 5`}
                    className="flex shrink-0 text-kaktus-amber"
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        aria-hidden="true"
                        className={cn(
                          "h-3.5 w-3.5",
                          star <= review.rating && "fill-kaktus-amber",
                        )}
                      />
                    ))}
                  </div>
                </header>
                <p className="text-sm leading-relaxed text-kaktus-text">
                  {review.comment}
                </p>
                <time
                  className="block text-xs text-kaktus-muted"
                  dateTime={review.createdAt}
                >
                  {new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium",
                  }).format(new Date(review.createdAt))}
                </time>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-kaktus-border bg-kaktus-surface/70 px-5 py-12 text-center">
            <h2 className="font-serif text-xl text-kaktus-text">
              Belum ada ulasan
            </h2>
            <p className="mt-2 text-sm text-kaktus-muted">
              Belum ada ulasan untuk kategori ini.
            </p>
          </div>
        )}
        {filtered.length > visible && (
          <div className="text-center">
            <Button
              variant="outline"
              onClick={() => setVisible((count) => count + 9)}
            >
              Muat lebih banyak
            </Button>
          </div>
        )}
      </section>
      <footer className="flex flex-col gap-3 rounded-2xl border border-kaktus-border bg-kaktus-surface/70 p-5 sm:flex-row sm:justify-center">
        <Button
          ref={openButtonRef}
          onClick={() => {
            setDialog(true);
            setMessage("");
          }}
        >
          Tulis ulasan
        </Button>
        <Link
          href="/reservasi"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border border-kaktus-border px-5 text-sm font-semibold text-kaktus-text hover:bg-kaktus-surface"
        >
          Reservasi ruangan
        </Link>
      </footer>
      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(false);
          }}
        >
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") setDialog(false);
              if (event.key === "Tab") {
                const focusable = Array.from(
                  event.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not(:disabled),input:not(:disabled):not([tabindex='-1']),select:not(:disabled),textarea:not(:disabled)",
                  ),
                );
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }
            }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-kaktus-border bg-kaktus-surface p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="review-dialog-title"
                className="font-serif text-2xl text-kaktus-text"
              >
                Tulis ulasan
              </h2>
              <button
                type="button"
                aria-label="Tutup formulir"
                onClick={() => setDialog(false)}
                className="rounded p-2 text-kaktus-muted focus-visible:ring-2 focus-visible:ring-kaktus-green"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="review-name">Nama</Label>
                <Input
                  id="review-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </div>
              <fieldset>
                <legend className="mb-2 text-xs font-medium text-kaktus-muted">
                  Rating *
                </legend>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rating ${star} dari 5`}
                      aria-pressed={rating === star}
                      onClick={() => setRating(star)}
                      className="rounded p-1 focus-visible:ring-2 focus-visible:ring-kaktus-green"
                    >
                      <Star
                        aria-hidden="true"
                        className={cn(
                          "h-6 w-6 text-kaktus-muted",
                          star <= rating &&
                            "fill-kaktus-amber text-kaktus-amber",
                        )}
                      />
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="space-y-1.5">
                <Label htmlFor="review-category">Pilihan item</Label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    id="review-category"
                    name="category"
                    className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 py-2 text-sm text-kaktus-text"
                  >
                    <option value="menu">Menu</option>
                    <option value="ruangan">Ruangan</option>
                  </select>
                  <Input
                    name="item"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Nama menu/ruangan"
                    aria-label="Nama menu atau ruangan"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="review-comment">
                  Komentar (maks. 300 karakter)
                </Label>
                <Textarea
                  id="review-comment"
                  name="comment"
                  required
                  minLength={5}
                  maxLength={300}
                />
              </div>
              <div className="absolute -left-[10000px]" aria-hidden="true">
                <label htmlFor="review-website">Website</label>
                <input
                  id="review-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              <div className="absolute -left-[10000px]" aria-hidden="true">
                <label htmlFor="review-website">Jangan isi</label>
                <input
                  id="review-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              {message && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm text-kaktus-green"
                >
                  {message}
                </p>
              )}
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Mengirim…" : "Kirim ulasan"}
              </Button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
