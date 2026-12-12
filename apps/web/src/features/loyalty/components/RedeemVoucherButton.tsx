"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { redeemVoucherAction } from "@/features/loyalty/actions/redeem-voucher";

interface RedeemVoucherButtonProps {
  tierId: string;
  tierName: string;
  pointCost: number;
  disabled?: boolean;
}

export function RedeemVoucherButton({
  tierId,
  tierName,
  pointCost,
  disabled,
}: RedeemVoucherButtonProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleRedeem = async () => {
    setIsLoading(true);
    setFeedback(null);

    const res = await redeemVoucherAction(tierId);
    setConfirmOpen(false);
    if (!res.success) {
      setFeedback({ type: "error", text: res.error });
      setIsLoading(false);
      return;
    }

    setFeedback({
      type: "success",
      text: `${tierName} berhasil ditukar! Kode: ${res.voucherCode}`,
    });
    setIsLoading(false);
    router.refresh();
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={disabled ? "secondary" : "primary"}
        size="sm"
        className="w-full"
        disabled={disabled || isLoading}
        onClick={() => setConfirmOpen(true)}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Memproses...
          </>
        ) : disabled ? (
          `Butuh ${pointCost} poin`
        ) : (
          `Tukar ${pointCost} poin`
        )}
      </Button>

      {feedback && (
        <p
          className={
            feedback.type === "success"
              ? "text-[11px] text-kaktus-green font-medium"
              : "text-[11px] text-kaktus-danger font-medium"
          }
        >
          {feedback.text}
        </p>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title={`Tukar ${pointCost} Poin?`}
        description={`Anda akan menukar ${pointCost} poin untuk mendapatkan voucher "${tierName}" (berlaku 30 hari). Poin yang sudah ditukar tidak dapat dikembalikan.`}
        confirmLabel="Ya, Tukar Poin"
        variant="primary"
        loading={isLoading}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleRedeem}
      />
    </div>
  );
}
