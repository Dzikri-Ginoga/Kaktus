"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteWorkerShiftAction } from "@/features/admin/actions/admin-actions";

export function ShiftDeleteAction({
  shiftId,
  hasReports,
}: {
  shiftId: string;
  hasReports: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="ghost"
        type="button"
        disabled={pending || hasReports}
        title={
          hasReports
            ? "Shift sudah memiliki laporan monitoring"
            : "Hapus jadwal shift ini"
        }
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await deleteWorkerShiftAction(shiftId);
            if (!res.success) {
              setError(res.error);
              return;
            }
            router.refresh();
          });
        }}
        className="h-8 px-2 text-xs text-kaktus-danger hover:bg-kaktus-danger-dark/50 hover:text-kaktus-danger disabled:text-kaktus-muted"
      >
        <Trash2 className="mr-1 h-3.5 w-3.5" />
        {pending ? "..." : "Hapus"}
      </Button>
      {error && <p className="text-[11px] text-kaktus-danger">{error}</p>}
    </div>
  );
}
