"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  deleteReviewAction,
  generateMonthlyAnalyticsSummaryAction,
  setReviewPublishedAction,
  updateSystemSettingAction,
  verifyMonitoringReportAction,
} from "@/features/admin/actions/admin-actions";

export function MonitoringVerifyAction({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await verifyMonitoringReportAction(id);
            if (!res.success) {
              setError(res.error ?? "Gagal memverifikasi laporan.");
            }
          });
        }}
      >
        {pending ? "..." : "Verifikasi"}
      </Button>
      {error && <p className="text-xs text-kaktus-danger">{error}</p>}
    </div>
  );
}

export function ReviewModerationAction({
  id,
  published,
}: {
  id: string;
  published: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant={published ? "secondary" : "primary"}
          disabled={pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const res = await setReviewPublishedAction({
                reviewId: id,
                published: !published,
              });
              if (!res.success) {
                setError(res.error ?? "Gagal memperbarui status ulasan.");
              }
            });
          }}
        >
          {published ? "Sembunyikan" : "Publikasikan"}
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={pending}
          onClick={() => setConfirmDelete(true)}
          aria-label="Hapus ulasan"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      {error && <p className="text-xs text-kaktus-danger">{error}</p>}
      <ConfirmDialog
        open={confirmDelete}
        title="Hapus ulasan ini?"
        description="Ulasan spam atau tidak pantas akan dihapus permanen dari sistem."
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setError(null);
          startTransition(async () => {
            const res = await deleteReviewAction(id);
            setConfirmDelete(false);
            if (!res.success) {
              setError(res.error ?? "Gagal menghapus ulasan.");
            }
          });
        }}
      />
    </div>
  );
}

export function SettingForm({
  settingKey,
  value,
}: {
  settingKey: string;
  value: string;
}) {
  const [val, setVal] = useState(value);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-end gap-1">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          setError(null);
          startTransition(async () => {
            const res = await updateSystemSettingAction({
              key: settingKey,
              value: val,
            });
            if (res.success) {
              setSaved(true);
            } else {
              setError(res.error ?? "Gagal menyimpan pengaturan.");
            }
          });
        }}
      >
        <Input
          className="h-10 w-56"
          value={val}
          onChange={(e) => {
            setVal(e.target.value);
            setSaved(false);
            setError(null);
          }}
        />
        <Button size="sm" type="submit" disabled={pending}>
          {pending ? "..." : saved ? "Tersimpan" : "Simpan"}
        </Button>
      </form>
      {error && <p className="text-xs text-kaktus-danger">{error}</p>}
    </div>
  );
}

export function GenerateAnalyticsSummaryAction({
  period,
  hasSummary,
}: {
  period: string;
  hasSummary: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={hasSummary ? "secondary" : "primary"}
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await generateMonthlyAnalyticsSummaryAction(period);
            if (!res.success) setError(res.error);
          });
        }}
      >
        {pending
          ? "Membuat ringkasan..."
          : hasSummary
            ? "Perbarui Ringkasan AI"
            : "Generate Ringkasan AI"}
      </Button>
      {error && <p className="text-xs text-kaktus-danger">{error}</p>}
    </div>
  );
}
