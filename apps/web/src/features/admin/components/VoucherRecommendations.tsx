"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { reviewVoucherRecommendationAction } from "@/features/admin/actions/admin-actions";
import {
  transactionVoucherConfig,
  validateDiscountOffer,
} from "@/features/admin/config/transaction-voucher";

type Row = {
  id: string;
  segmentLabel: string;
  predictedBehavior: string;
  confidence: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CONTROL";
  createdAt: string;
  user: { name: string; phone: string };
  sale: { receiptNumber: string; total: number; createdAt: string } | null;
};

type Offer = {
  type?: string;
  selectedBenefit?: "discount" | "free-extra-hour" | "non-discount";
  percent?: number;
  maxAmount?: number;
  validityDays?: number;
};

type Behavior = {
  voucherTitle?: string;
  recommendation?: string;
  reason?: string;
  segmentSource?: "Model" | "Aturan";
  rawModelLabel?: string;
  modelSegment?: string;
  modelClusterId?: number;
  requiresManualReview?: boolean;
  offer?: Offer;
};

type Props = {
  rows: Row[];
  segmentCounts: { segment: string; count: number }[];
  pending: number;
  unclassifiedSummary: {
    unclassifiedQuantity: number;
    totalQuantity: number;
    unclassifiedPercent: number;
  };
};

function parseBehavior(raw: string): Behavior {
  try {
    return JSON.parse(raw) as Behavior;
  } catch {
    return { voucherTitle: raw };
  }
}

function formatOffer(offer: Offer | undefined) {
  if (!offer) return "Belum ada manfaat";
  if (offer.type === "non-discount") return "Manfaat non-diskon";
  if (offer.type === "room")
    return `Diskon ${offer.percent ?? 0}% atau +1 jam gratis`;
  return `Diskon ${offer.percent ?? 0}%, maks. Rp${(offer.maxAmount ?? 0).toLocaleString("id-ID")}`;
}

function transactionText(row: Row) {
  if (!row.sale) {
    return `Struk tidak tertaut · rekomendasi ${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.createdAt))}`;
  }
  const date = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(row.sale.createdAt));
  const total = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(row.sale.total);
  return `${row.sale.receiptNumber} · ${date} · ${total}`;
}

export function VoucherRecommendations({
  rows,
  segmentCounts,
  pending,
  unclassifiedSummary,
}: Props) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [raisedBenefit, setRaisedBenefit] = useState<Record<string, boolean>>(
    {},
  );
  const [busy, startTransition] = useTransition();
  const [predicting, setPredicting] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const query = search.trim().toLocaleLowerCase("id-ID");
        return (
          (segment === "all" || row.segmentLabel === segment) &&
          (status === "all" || row.status === status) &&
          (!query ||
            `${row.user.name} ${row.user.phone} ${row.sale?.receiptNumber ?? ""} ${row.segmentLabel}`
              .toLocaleLowerCase("id-ID")
              .includes(query))
        );
      }),
    [rows, search, segment, status],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const visibleRows = filtered.slice((page - 1) * 10, page * 10);
  const total = segmentCounts.reduce((sum, row) => sum + row.count, 0);
  const configuredCounts = transactionVoucherConfig.segments.map(
    (segmentInfo) => ({
      ...segmentInfo,
      count:
        segmentCounts.find((row) => row.segment.startsWith(segmentInfo.name))
          ?.count ?? 0,
    }),
  );
  const controlCount = rows.filter((row) => row.status === "CONTROL").length;

  async function runPrediction() {
    if (predicting) return;
    setNotice("");
    setPredicting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 55000);
    try {
      const response = await fetch(
        "/api/admin/voucher-recommendations/predict",
        { method: "POST", signal: controller.signal },
      );
      const rawText = await response.text();
      let result: Record<string, unknown> = {};
      try {
        result = rawText
          ? (JSON.parse(rawText) as Record<string, unknown>)
          : {};
      } catch {
        throw new Error(
          response.ok
            ? "Respons server tidak valid."
            : `Prediksi gagal (HTTP ${response.status}). Coba lagi sebentar.`,
        );
      }
      if (!response.ok) {
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : `Prediksi gagal (HTTP ${response.status}).`,
        );
      }
      setNotice(
        `Selesai: ${Number(result.processed ?? 0)} rekomendasi; ${Number(result.control ?? 0)} kelompok pembanding; ${Number(result.manualReview ?? 0)} perlu tinjauan manual; ${Number(result.skipped ?? 0)} transaksi dilewati; ${Number(result.unclassifiedPercent ?? 0).toFixed(1)}% item masuk lain.`,
      );
      router.refresh();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setNotice("Permintaan terlalu lama (timeout). Coba ulangi lagi.");
      } else {
        setNotice(error instanceof Error ? error.message : "Prediksi gagal.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setPredicting(false);
    }
  }

  function updateRaised(row: Row, behavior: Behavior, form: HTMLFormElement) {
    const percent = Number(
      (form.elements.namedItem("discountPercent") as HTMLInputElement).value,
    );
    const amount = Number(
      (form.elements.namedItem("discountAmount") as HTMLInputElement).value,
    );
    const days = Number(
      (form.elements.namedItem("validityDays") as HTMLInputElement).value,
    );
    setRaisedBenefit((current) => ({
      ...current,
      [row.id]:
        percent > (behavior.offer?.percent ?? 0) ||
        amount > (behavior.offer?.maxAmount ?? 0) ||
        days > (behavior.offer?.validityDays ?? 30),
    }));
  }

  function decide(
    row: Row,
    decision: "APPROVED" | "REJECTED",
    form?: HTMLFormElement | null,
  ) {
    const behavior = parseBehavior(row.predictedBehavior);
    if (behavior.requiresManualReview) {
      setNotice("Label model belum dipetakan; voucher perlu tinjauan manual.");
      return;
    }
    const values = form ? new FormData(form) : null;
    const input = {
      recommendationId: row.id,
      decision,
      voucherTitle: String(
        values?.get("voucherTitle") ?? behavior.voucherTitle ?? "",
      ),
      recommendation: String(
        values?.get("recommendation") ?? behavior.recommendation ?? "",
      ),
      discountPercent: Number(
        values?.get("discountPercent") ?? behavior.offer?.percent ?? 0,
      ),
      discountAmount: Number(
        values?.get("discountAmount") ?? behavior.offer?.maxAmount ?? 0,
      ),
      validityDays: Number(
        values?.get("validityDays") ?? behavior.offer?.validityDays ?? 14,
      ),
      benefitType: String(
        values?.get("benefitType") ??
          behavior.offer?.selectedBenefit ??
          (behavior.offer?.type === "non-discount"
            ? "non-discount"
            : "discount"),
      ) as "discount" | "free-extra-hour" | "non-discount",
      reason: String(values?.get("editReason") ?? ""),
    };
    const error = validateDiscountOffer(input);
    if (error) {
      setNotice(error);
      return;
    }
    startTransition(async () => {
      const result = await reviewVoucherRecommendationAction(input);
      if (result.success) {
        setNotice(
          "issuedVoucherCode" in result && result.issuedVoucherCode
            ? `Rekomendasi disetujui dan voucher ${result.issuedVoucherCode} diterbitkan ke akun member.`
            : "Keputusan admin tersimpan.",
        );
        setEditingId(null);
        router.refresh();
      } else {
        setNotice(result.error);
      }
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-kaktus-text">
            Rekomendasi Voucher
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-kaktus-muted">
            Rekomendasi voucher berdasarkan riwayat transaksi member. Klik
            Setujui untuk langsung menerbitkan voucher aktif ke akun member.
          </p>
        </div>
        <Button onClick={runPrediction} disabled={busy || predicting}>
          {predicting ? "Memproses…" : "Jalankan prediksi"}
        </Button>
      </header>
      {notice && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-kaktus-border bg-kaktus-surface p-3 text-sm text-kaktus-text"
        >
          {notice}
        </p>
      )}
      <section
        aria-label="Ringkasan segmen"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            label: "Segmen dengan rekomendasi",
            value: configuredCounts.filter((row) => row.count > 0).length,
          },
          { label: "Total rekomendasi", value: rows.length },
          { label: "Menunggu persetujuan", value: pending },
          { label: "Kelompok pembanding", value: controlCount },
        ].map((metric) => (
          <Card key={metric.label}>
            <CardContent className="p-4">
              <p className="text-xs text-kaktus-muted">{metric.label}</p>
              <p className="mt-2 font-sans text-3xl font-semibold tabular-nums text-kaktus-text">
                {metric.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>
      <Card>
        <CardContent className="p-4">
          <details className="group">
            <summary className="cursor-pointer list-none font-semibold text-kaktus-text flex items-center justify-between gap-2 text-sm">
              <span>Detail pemetaan kategori transaksi (opsional)</span>
              <span className="text-xs font-normal text-kaktus-muted group-open:hidden">
                Tampilkan
              </span>
              <span className="hidden text-xs font-normal text-kaktus-muted group-open:inline">
                Sembunyikan
              </span>
            </summary>
            <div className="mt-3 space-y-3 border-t border-kaktus-border pt-3">
              <p className="text-sm text-kaktus-muted">
                Kategori dan nama item yang tidak cocok dengan pemetaan masuk
                kategori lain.
              </p>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {transactionVoucherConfig.categoryProposals.map((proposal) => (
                  <li
                    key={`${proposal.itemName}-${proposal.field}`}
                    className="rounded border border-kaktus-border p-2"
                  >
                    <span className="font-medium text-kaktus-text">
                      {proposal.itemName}
                    </span>
                    : {proposal.field}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-kaktus-text">
                Item masuk kategori lain:{" "}
                {unclassifiedSummary.unclassifiedQuantity.toLocaleString(
                  "id-ID",
                )}{" "}
                dari {unclassifiedSummary.totalQuantity.toLocaleString("id-ID")}{" "}
                ({unclassifiedSummary.unclassifiedPercent.toFixed(1)}%).
              </p>
            </div>
          </details>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-4 md:p-5">
          <h2 className="font-serif text-xl font-semibold text-kaktus-text">
            Distribusi segmen
          </h2>
          {total ? (
            <div
              role="img"
              aria-label={`Distribusi ${total} rekomendasi berdasarkan segmen`}
              className="space-y-3"
            >
              {configuredCounts.map((row) => (
                <div
                  key={row.clusterId}
                  className="grid grid-cols-[minmax(0,1fr)_2fr_auto] items-center gap-3 text-xs text-kaktus-muted"
                >
                  <span className="truncate">{row.name}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-kaktus-surface-alt">
                    <div
                      className="h-full rounded-full bg-kaktus-green"
                      style={{
                        width: `${total ? (row.count / total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span>{row.count}</span>
                </div>
              ))}
              <div className="grid grid-cols-[minmax(0,1fr)_2fr_auto] items-center gap-3 text-xs text-kaktus-muted">
                <span>Kelompok pembanding</span>
                <div className="h-2 overflow-hidden rounded-full bg-kaktus-surface-alt">
                  <div
                    className="h-full bg-kaktus-muted"
                    style={{
                      width: `${total ? (controlCount / total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span>{controlCount}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-kaktus-muted">Belum ada rekomendasi.</p>
          )}
        </CardContent>
      </Card>
      <section className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Cari pelanggan atau transaksi</span>
            <Search className="absolute left-3 top-3 h-4 w-4 text-kaktus-muted" />
            <Input
              className="pl-9"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, telepon, struk…"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-kaktus-muted">
            Segmen
            <select
              value={segment}
              onChange={(event) => {
                setSegment(event.target.value);
                setPage(1);
              }}
              className="max-w-[220px] rounded-lg border border-kaktus-border bg-kaktus-surface px-3 py-2 text-kaktus-text"
            >
              <option value="all">Semua</option>
              {segmentCounts.map((row) => (
                <option key={row.segment} value={row.segment}>
                  {row.segment}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-kaktus-muted">
            Status
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-kaktus-border bg-kaktus-surface px-3 py-2 text-kaktus-text"
            >
              <option value="all">Semua</option>
              <option value="PENDING">Menunggu</option>
              <option value="APPROVED">Disetujui</option>
              <option value="REJECTED">Ditolak</option>
              <option value="CONTROL">Pembanding</option>
            </select>
          </label>
        </div>
        {visibleRows.length ? (
          <div className="space-y-3">
            {visibleRows.map((row) => {
              const behavior = parseBehavior(row.predictedBehavior);
              const manual = Boolean(behavior.requiresManualReview);
              const source =
                behavior.segmentSource ??
                (row.status === "CONTROL" ? "Aturan" : "Model");
              const displaySegment = manual
                ? "Perlu tinjauan manual"
                : source === "Model" && behavior.modelClusterId !== undefined
                  ? (transactionVoucherConfig.modelLabels[
                      behavior.modelClusterId as keyof typeof transactionVoucherConfig.modelLabels
                    ]?.name ?? row.segmentLabel)
                  : row.segmentLabel;
              const formId = `offer-form-${row.id}`;
              return (
                <Card key={row.id}>
                  <CardContent className="grid gap-4 p-4 xl:grid-cols-[1fr_1.2fr_auto]">
                    <div className="space-y-1">
                      <p className="font-semibold text-kaktus-text">
                        {row.user.name}
                      </p>
                      <p className="text-xs text-kaktus-muted">
                        {transactionText(row)}
                      </p>
                      <p className="text-xs text-kaktus-green">
                        {displaySegment}
                      </p>
                      {(manual ||
                        behavior.rawModelLabel ||
                        behavior.modelSegment) && (
                        <p className="text-xs text-kaktus-muted">
                          Label model:{" "}
                          {behavior.rawModelLabel ??
                            behavior.modelSegment ??
                            "tidak dikenali"}
                        </p>
                      )}
                      <p className="text-xs text-kaktus-muted">
                        Sumber segmen: {source}
                      </p>
                      <p
                        className={`text-xs ${row.confidence < 0.6 ? "font-semibold text-kaktus-danger" : "text-kaktus-muted"}`}
                      >
                        {row.confidence < 0.6
                          ? "Keyakinan model rendah: "
                          : "Keyakinan model: "}
                        {(row.confidence * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setEditingId(editingId === row.id ? null : row.id)
                        }
                        disabled={row.status !== "PENDING" || manual}
                      >
                        Ubah
                      </Button>
                      {editingId === row.id && !manual && (
                        <form
                          id={formId}
                          onSubmit={(event) => event.preventDefault()}
                          className="grid gap-2"
                        >
                          <label className="text-xs text-kaktus-muted">
                            Voucher disarankan
                            <Input
                              name="voucherTitle"
                              defaultValue={behavior.voucherTitle}
                              maxLength={100}
                            />
                          </label>
                          <label className="text-xs text-kaktus-muted">
                            Detail rekomendasi
                            <Textarea
                              name="recommendation"
                              defaultValue={behavior.recommendation}
                              maxLength={500}
                            />
                          </label>
                          <label className="text-xs text-kaktus-muted">
                            Jenis manfaat
                            <select
                              name="benefitType"
                              defaultValue={
                                behavior.offer?.selectedBenefit ??
                                (behavior.offer?.type === "non-discount"
                                  ? "non-discount"
                                  : "discount")
                              }
                              className="mt-1 w-full rounded-lg border border-kaktus-border bg-kaktus-surface px-3 py-2 text-kaktus-text"
                            >
                              <option value="discount">Diskon</option>
                              {behavior.offer?.type === "room" && (
                                <option value="free-extra-hour">
                                  +1 jam gratis
                                </option>
                              )}
                              {behavior.offer?.type === "non-discount" && (
                                <option value="non-discount">
                                  Minuman gratis / upgrade
                                </option>
                              )}
                            </select>
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-xs text-kaktus-muted">
                              Diskon %
                              <Input
                                name="discountPercent"
                                type="number"
                                min="0"
                                max="20"
                                step="0.1"
                                defaultValue={behavior.offer?.percent ?? 0}
                                onChange={(event) =>
                                  updateRaised(
                                    row,
                                    behavior,
                                    event.currentTarget.form!,
                                  )
                                }
                              />
                            </label>
                            <label className="text-xs text-kaktus-muted">
                              Maks. nominal
                              <Input
                                name="discountAmount"
                                type="number"
                                min="0"
                                max="25000"
                                defaultValue={behavior.offer?.maxAmount ?? 0}
                                onChange={(event) =>
                                  updateRaised(
                                    row,
                                    behavior,
                                    event.currentTarget.form!,
                                  )
                                }
                              />
                            </label>
                            <label className="text-xs text-kaktus-muted">
                              Berlaku (hari)
                              <Input
                                name="validityDays"
                                type="number"
                                min="7"
                                max="30"
                                defaultValue={
                                  behavior.offer?.validityDays ?? 14
                                }
                                onChange={(event) =>
                                  updateRaised(
                                    row,
                                    behavior,
                                    event.currentTarget.form!,
                                  )
                                }
                              />
                            </label>
                          </div>
                          {raisedBenefit[row.id] && (
                            <label className="text-xs text-kaktus-muted">
                              Alasan kenaikan manfaat wajib diisi
                              <Input name="editReason" maxLength={500} />
                            </label>
                          )}
                          {behavior.reason && (
                            <p className="text-xs text-kaktus-muted">
                              Alasan model: {behavior.reason}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 xl:items-end">
                      <span className="rounded-full border border-kaktus-border px-3 py-1 text-xs text-kaktus-text">
                        {manual
                          ? "Tinjauan manual"
                          : row.status === "PENDING"
                            ? "Menunggu"
                            : row.status === "APPROVED"
                              ? "Disetujui"
                              : row.status === "REJECTED"
                                ? "Ditolak"
                                : "Pembanding"}
                      </span>
                      {manual && (
                        <p className="max-w-40 text-xs text-kaktus-muted">
                          Voucher tidak dibuat. Petakan label model sebelum
                          persetujuan.
                        </p>
                      )}
                      {row.status === "PENDING" && !manual && (
                        <>
                          <Button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const form = document.getElementById(
                                formId,
                              ) as HTMLFormElement | null;
                              decide(row, "APPROVED", form);
                            }}
                            className="bg-kaktus-green-solid text-kaktus-green-ink"
                          >
                            Setujui
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              const form = document.getElementById(
                                formId,
                              ) as HTMLFormElement | null;
                              decide(row, "REJECTED", form);
                            }}
                          >
                            Tolak
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-kaktus-muted">
            Tidak ada rekomendasi sesuai filter.
          </p>
        )}
        {filtered.length > 10 && (
          <div className="flex items-center justify-center gap-3">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Sebelumnya
            </Button>
            <span className="text-sm text-kaktus-muted">
              Halaman {page} dari {pages}
            </span>
            <Button
              variant="outline"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Berikutnya
            </Button>
          </div>
        )}
      </section>
      <Card>
        <CardContent className="space-y-3 p-4 text-sm text-kaktus-muted">
          <h2 className="font-semibold text-kaktus-text">Arti segmen model</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {transactionVoucherConfig.segments.map((item) => (
              <li
                key={item.clusterId}
                className="rounded-lg border border-kaktus-border p-3"
              >
                <p className="font-medium text-kaktus-text">
                  {transactionVoucherConfig.modelLabels[
                    item.clusterId as keyof typeof transactionVoucherConfig.modelLabels
                  ]?.name ?? item.name}
                </p>
                <p className="mt-1">{item.meaning}</p>
                <p className="mt-1 text-xs">
                  Label model:{" "}
                  {transactionVoucherConfig.modelLabels[
                    item.clusterId as keyof typeof transactionVoucherConfig.modelLabels
                  ]?.raw ?? item.name}
                </p>
                <p className="mt-1 text-xs">
                  Usulan manfaat:{" "}
                  {formatOffer(
                    transactionVoucherConfig.offers[item.offerCategory],
                  )}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
