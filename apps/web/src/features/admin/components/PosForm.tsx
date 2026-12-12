"use client";

import { useMemo, useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatRupiah } from "@/lib/money";
import { createSaleAction } from "@/features/admin/actions/admin-actions";

type MenuItem = { id: string; name: string; category: string; price: number };

export function PosForm({ menuItems }: { menuItems: MenuItem[] }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [method, setMethod] = useState<"CASH" | "DEBIT" | "QRIS" | "TRANSFER">(
    "CASH",
  );
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const total = useMemo(
    () =>
      menuItems.reduce(
        (sum, item) => sum + item.price * (cart[item.id] ?? 0),
        0,
      ),
    [cart, menuItems],
  );

  const change = (id: string, delta: number) =>
    setCart((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + delta),
    }));
  const checkout = () => {
    setMessage(null);
    startTransition(async () => {
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
      const result = await createSaleAction({
        customerName,
        customerPhone,
        paymentMethod: method,
        items,
      });
      if (!result.success) {
        setMessage(result.error);
        return;
      }
      setMessage(`Transaksi tersimpan. Struk ${result.receiptNumber}`);
      setCart({});
      setCustomerName("");
      setCustomerPhone("");
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label>Nama tamu</Label>
          <Input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Opsional"
          />
        </div>
        <div>
          <Label>No. HP member</Label>
          <Input
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="Opsional, untuk deteksi member"
          />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {menuItems.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{item.name}</p>
              <p className="text-xs text-kaktus-muted">
                {item.category} · {formatRupiah(item.price)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => change(item.id, -1)}
                disabled={!cart[item.id]}
              >
                <Minus className="h-3 w-3" />
              </Button>
              <span className="w-4 text-center text-sm">
                {cart[item.id] ?? 0}
              </span>
              <Button size="sm" onClick={() => change(item.id, 1)}>
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-kaktus-border p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm text-kaktus-muted">Total</span>
          <span className="text-xl font-semibold text-kaktus-green">
            {formatRupiah(total)}
          </span>
        </div>
        <div className="mt-3 flex gap-2">
          <select
            value={method}
            onChange={(e) =>
              setMethod(
                e.target.value as "CASH" | "DEBIT" | "QRIS" | "TRANSFER",
              )
            }
            className="h-12 flex-1 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm"
          >
            <option value="CASH">Tunai</option>
            <option value="DEBIT">Debit</option>
            <option value="QRIS">QRIS</option>
            <option value="TRANSFER">Transfer</option>
          </select>
          <Button disabled={pending || total === 0} onClick={checkout}>
            {pending ? "Memproses..." : "Bayar & cetak struk"}
          </Button>
        </div>
        {message && <p className="mt-3 text-xs text-kaktus-green">{message}</p>}
      </div>
    </div>
  );
}
