import React from "react";
import { formatRupiah } from "@/lib/money";

interface PriceBreakdownProps {
  roomSubtotal: number;
  addonSubtotal?: number;
  fnbSubtotal?: number;
  serviceCharge?: number;
  discount?: number;
  total: number;
}

export function PriceBreakdown({
  roomSubtotal,
  addonSubtotal = 0,
  fnbSubtotal = 0,
  serviceCharge = 0,
  discount = 0,
  total,
}: PriceBreakdownProps) {
  return (
    <div className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Sewa Ruangan</span>
        <span>{formatRupiah(roomSubtotal)}</span>
      </div>
      {addonSubtotal > 0 && (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Add-on Fasilitas</span>
          <span>{formatRupiah(addonSubtotal)}</span>
        </div>
      )}
      {fnbSubtotal > 0 && (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Paket / Menu F&B</span>
          <span>{formatRupiah(fnbSubtotal)}</span>
        </div>
      )}
      {serviceCharge > 0 && (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Service F&B</span>
          <span>{formatRupiah(serviceCharge)}</span>
        </div>
      )}
      {discount > 0 && (
        <div className="flex justify-between text-kaktus-danger">
          <span>Potongan Voucher</span>
          <span>-{formatRupiah(discount)}</span>
        </div>
      )}
      <div className="border-t border-kaktus-border pt-2 flex justify-between font-semibold text-kaktus-text">
        <span>Total Pembayaran</span>
        <span>{formatRupiah(total)}</span>
      </div>
    </div>
  );
}
