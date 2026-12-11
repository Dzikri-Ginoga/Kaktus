"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  generateMonthlyAnalyticsSummaryAction,
  setReviewPublishedAction,
  updateSystemSettingAction,
  verifyMonitoringReportAction,
} from "@/features/admin/actions/admin-actions";

export function MonitoringVerifyAction({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await verifyMonitoringReportAction(id);
        })
      }
    >
      {pending ? "..." : "Verifikasi"}
    </Button>
  );
}

export function ReviewModerationAction({
  id,
  published,
}: {
  id: string;
  published: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant={published ? "secondary" : "primary"}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await setReviewPublishedAction({
            reviewId: id,
            published: !published,
          });
        })
      }
    >
      {published ? "Sembunyikan" : "Publikasikan"}
    </Button>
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
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        startTransition(async () => {
          const res = await updateSystemSettingAction({
            key: settingKey,
            value: val,
          });
          if (res.success) setSaved(true);
        });
      }}
    >
      <Input
        className="h-10 w-56"
        value={val}
        onChange={(e) => {
          setVal(e.target.value);
          setSaved(false);
        }}
      />
      <Button size="sm" type="submit" disabled={pending}>
        {pending ? "..." : saved ? "Tersimpan" : "Simpan"}
      </Button>
    </form>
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
