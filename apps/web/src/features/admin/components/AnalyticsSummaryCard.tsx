"use client";

import { useState, useTransition } from "react";
import { Clock, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { AnalyticsMonthPicker } from "@/features/admin/components/AnalyticsMonthPicker";
import {
  generateMonthlyAnalyticsSummaryAction,
  resetMonthlyAnalyticsSummaryAction,
} from "@/features/admin/actions/admin-actions";

type MonthOption = {
  value: string;
  label: string;
};

type AnalyticsSummaryCardProps = {
  period: string;
  periodLabel: string;
  availableMonths: MonthOption[];
  tab: string;
  range: number;
  summary: string | null;
  summaryUpdatedAtLabel: string | null;
};

export function AnalyticsSummaryCard({
  period,
  periodLabel,
  availableMonths,
  tab,
  range,
  summary,
  summaryUpdatedAtLabel,
}: AnalyticsSummaryCardProps) {
  const [error, setError] = useState<string | null>(null);
  const [lastModel, setLastModel] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isGenerating, startGenerate] = useTransition();
  const [isResetting, startReset] = useTransition();

  const isBusy = isGenerating || isResetting;
  const hasSummary = Boolean(summary);

  function handleGenerate() {
    setError(null);
    startGenerate(async () => {
      const res = await generateMonthlyAnalyticsSummaryAction(period);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setLastModel(res.modelName !== "unknown" ? res.modelName : null);
    });
  }

  function handleReset() {
    setError(null);
    setLastModel(null);
    startReset(async () => {
      const res = await resetMonthlyAnalyticsSummaryAction(period);
      setConfirmResetOpen(false);
      if (!res.success) {
        setError(res.error);
      }
    });
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Ringkasan bulanan {periodLabel}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-xs text-kaktus-muted">
            <span>Periode {period}</span>
            {hasSummary && summaryUpdatedAtLabel && !isGenerating && (
              <span className="inline-flex items-center gap-1 rounded-full border border-kaktus-border bg-kaktus-surface px-2.5 py-0.5 text-[11px] font-medium text-kaktus-text">
                <Clock className="h-3 w-3 text-kaktus-green" />
                Terakhir diperbarui: {summaryUpdatedAtLabel}
                {lastModel ? ` · ${lastModel}` : ""}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AnalyticsMonthPicker
            period={period}
            availableMonths={availableMonths}
            tab={tab}
            range={range}
          />
          {hasSummary && (
            <Button
              size="sm"
              variant="secondary"
              disabled={isBusy}
              onClick={() => setConfirmResetOpen(true)}
              title="Kosongkan cache ringkasan untuk periode ini"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              {isResetting ? "Mereset..." : "Reset"}
            </Button>
          )}
          <Button
            size="sm"
            variant={hasSummary ? "secondary" : "primary"}
            disabled={isBusy}
            onClick={handleGenerate}
          >
            {isGenerating ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            )}
            {isGenerating
              ? "Menganalisis..."
              : hasSummary
                ? "Perbarui Ringkasan AI"
                : "Generate Ringkasan AI"}
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {isGenerating ? (
          <div className="space-y-3 py-1" role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-xs font-medium text-kaktus-green">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                Menganalisis data patroli periode {periodLabel} dengan Gemini
                AI...
              </span>
            </div>
            <div className="space-y-2 animate-pulse">
              <div className="h-3.5 w-full rounded bg-kaktus-surface-hover" />
              <div className="h-3.5 w-11/12 rounded bg-kaktus-surface-hover" />
              <div className="h-3.5 w-4/5 rounded bg-kaktus-surface-hover" />
            </div>
          </div>
        ) : isResetting ? (
          <p className="text-sm text-kaktus-muted">
            Mengosongkan cache ringkasan periode {periodLabel}...
          </p>
        ) : summary ? (
          <p className="whitespace-pre-line text-sm leading-relaxed">
            {summary}
          </p>
        ) : (
          <p className="text-sm text-kaktus-muted">
            Ringkasan belum tersedia. Klik{" "}
            <span className="font-medium text-kaktus-text">
              Generate Ringkasan AI
            </span>{" "}
            untuk membuat ringkasan periode ini.
          </p>
        )}

        {error && <p className="mt-3 text-xs text-kaktus-danger">{error}</p>}
      </CardContent>
      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Ringkasan AI?"
        description={`Cache ringkasan AI untuk periode ${periodLabel} (${period}) akan dihapus dan perlu di-generate ulang jika dibutuhkan.`}
        confirmLabel="Ya, Reset Ringkasan"
        variant="danger"
        loading={isResetting}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleReset}
      />
    </Card>
  );
}
