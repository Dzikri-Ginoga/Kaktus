"use client";

import { useMemo, useState, useTransition } from "react";
import { Minus, Plus, Search, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatRupiah } from "@/lib/money";
import { createSaleAction } from "@/features/admin/actions/admin-actions";

type MenuItem = { id: string; name: string; category: string; price: number };

export function PosForm({ menuItems }: { menuItems: MenuItem[] }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [method, setMethod] = useState<"CASH" | "DEBIT" | "QRIS" | "TRANSFER">(
    "CASH",
  );
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(menuItems.map((m) => m.category))),
    [menuItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [menuItems, searchQuery, categoryFilter]);

  const cartItems = useMemo(
    () =>
      menuItems
        .filter((item) => (cart[item.id] ?? 0) > 0)
        .map((item) => ({
          ...item,
          quantity: cart[item.id] ?? 0,
          subtotal: item.price * (cart[item.id] ?? 0),
        })),
    [cart, menuItems],
  );

  const total = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.subtotal, 0),
    [cartItems],
  );

  const change = (id: string, delta: number) =>
    setCart((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + delta),
    }));

  const checkout = () => {
    setFeedback(null);
    startTransition(async () => {
      const items = cartItems.map((item) => ({
        menuItemId: item.id,
        quantity: item.quantity,
      }));
      const result = await createSaleAction({
        customerName,
        customerPhone,
        paymentMethod: method,
        items,
      });
      if (!result.success) {
        setFeedback({ type: "error", text: result.error });
        return;
      }
      const pointsText =
        result.pointsEarned > 0
          ? ` · +${result.pointsEarned} poin untuk ${result.memberName ?? "member"}`
          : "";
      setFeedback({
        type: "success",
        text: `Transaksi tersimpan. Nomor transaksi ${result.receiptNumber}${pointsText}`,
      });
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

      {/* Pencarian & filter kategori menu */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-kaktus-muted" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu kopi, minuman, atau makanan..."
            className="h-10 pl-9 text-xs"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter kategori POS"
          className="h-10 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text"
        >
          <option value="ALL">Semua kategori ({menuItems.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {filteredItems.length === 0 ? (
        <p className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-4 text-center text-xs text-kaktus-muted">
          Menu tidak ditemukan. Ubah kata kunci atau kategori.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                  qty > 0
                    ? "border-kaktus-green/50 bg-kaktus-green-tint"
                    : "border-kaktus-border bg-kaktus-surface-alt"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="text-xs text-kaktus-muted">
                    {item.category} · {formatRupiah(item.price)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => change(item.id, -1)}
                    disabled={!qty}
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-4 text-center text-sm">{qty}</span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => change(item.id, 1)}
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ringkasan Keranjang & Checkout */}
      <div className="rounded-xl border border-kaktus-border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-kaktus-text">
            <ShoppingBag className="h-4 w-4 text-kaktus-green" />
            Ringkasan keranjang ({cartItems.reduce(
              (s, i) => s + i.quantity,
              0,
            )}{" "}
            item)
          </div>
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={() => setCart({})}
              className="inline-flex items-center gap-1 text-[11px] text-kaktus-muted hover:text-kaktus-danger"
            >
              <Trash2 className="h-3 w-3" />
              Kosongkan
            </button>
          )}
        </div>

        {cartItems.length > 0 && (
          <ul className="space-y-1 border-b border-kaktus-border/60 pb-3 text-xs">
            {cartItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 text-kaktus-muted"
              >
                <span className="truncate">
                  {item.name} × {item.quantity}
                </span>
                <span className="shrink-0 font-medium text-kaktus-text">
                  {formatRupiah(item.subtotal)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between">
          <span className="text-sm text-kaktus-muted">Total</span>
          <span className="text-xl font-semibold text-kaktus-green">
            {formatRupiah(total)}
          </span>
        </div>
        <div className="flex gap-2">
          <select
            value={method}
            onChange={(e) =>
              setMethod(
                e.target.value as "CASH" | "DEBIT" | "QRIS" | "TRANSFER",
              )
            }
            aria-label="Metode pembayaran"
            className="h-12 flex-1 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm"
          >
            <option value="CASH">Tunai</option>
            <option value="DEBIT">Kartu Debit</option>
            <option value="QRIS">QRIS</option>
            <option value="TRANSFER">Transfer Bank</option>
          </select>
          <Button
            type="button"
            disabled={pending || total === 0}
            onClick={checkout}
          >
            {pending ? "Menyimpan..." : "Simpan Transaksi"}
          </Button>
        </div>
        {feedback && (
          <p
            className={`text-xs ${
              feedback.type === "error"
                ? "text-kaktus-danger"
                : "text-kaktus-green"
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>
    </div>
  );
}
