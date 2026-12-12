"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const handleDelete = () => {
    setError(null);
    startTransition(async () => {
      const res = await deleteWorkerShiftAction(shiftId);
      setConfirmOpen(false);
      if (!res.success) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  };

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
        onClick={() => setConfirmOpen(true)}
        className="h-8 px-2 text-xs text-kaktus-danger hover:bg-kaktus-danger-dark/50 hover:text-kaktus-danger disabled:text-kaktus-muted"
      >
        <Trash2 className="mr-1 h-3.5 w-3.5" />
        {pending ? "..." : "Hapus"}
      </Button>
      {error && <p className="text-[11px] text-kaktus-danger">{error}</p>}
      <ConfirmDialog
        open={confirmOpen}
        title="Hapus Jadwal Shift?"
        description="Jadwal shift worker ini akan dihapus permanen. Pastikan tidak ada perubahan jadwal mendadak yang belum diinformasikan."
        confirmLabel="Ya, Hapus Shift"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
