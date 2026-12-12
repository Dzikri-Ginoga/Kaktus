"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { voidSaleAction } from "@/features/admin/actions/catalog-actions";

export function SaleVoidAction({
  saleId,
  receiptNumber,
  hasMember,
}: {
  saleId: string;
  receiptNumber: string;
  hasMember: boolean;
}) {
  const router = useRouter();
  const [openForm, setOpenForm] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const executeVoid = () => {
    setError(null);
    startTransition(async () => {
      const res = await voidSaleAction({ saleId, reason });
      setConfirmOpen(false);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setOpenForm(false);
      setReason("");
      router.refresh();
    });
  };

  if (!openForm) {
    return (
      <Button
        type="button"
        size="sm"
        variant="danger"
        onClick={() => {
          setError(null);
          setOpenForm(true);
        }}
      >
        <Ban className="mr-1 h-3 w-3" />
        Void
      </Button>
    );
  }

  return (
    <div className="space-y-1.5 text-left min-w-[220px]">
      <div className="flex gap-1.5">
        <Input
          placeholder="Alasan void (min 3 huruf)..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-8 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="danger"
          disabled={pending || reason.trim().length < 3}
          onClick={() => setConfirmOpen(true)}
        >
          OK
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => setOpenForm(false)}
        >
          Batal
        </Button>
      </div>
      {error && <p className="text-[11px] text-kaktus-danger">{error}</p>}

      <ConfirmDialog
        open={confirmOpen}
        title={`Void Transaksi ${receiptNumber}?`}
        description={
          hasMember
            ? "Transaksi akan dikeluarkan dari laporan penjualan. Peringatan: jika transaksi ini memberi poin member, poin akan ditarik kembali (ADJUSTMENT) dan saldo member bisa menjadi minus."
            : "Transaksi akan ditandai VOID dan dikeluarkan dari laporan penjualan."
        }
        confirmLabel="Ya, Void Transaksi"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={executeVoid}
      />
    </div>
  );
}
