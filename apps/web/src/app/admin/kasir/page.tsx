import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PaginationNav } from "@/components/shared/PaginationNav";
import { PosForm } from "@/features/admin/components/PosForm";
import { SaleVoidAction } from "@/features/admin/components/SaleVoidAction";
import {
  getAdminPosCatalog,
  getAdminSales,
} from "@/features/admin/queries/admin-queries";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { formatRupiah } from "@/lib/money";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Tunai",
  DEBIT: "Kartu Debit",
  QRIS: "QRIS",
  TRANSFER: "Transfer Bank",
};

export default async function AdminKasirPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const [{ menuItems }, salesResult] = await Promise.all([
    getAdminPosCatalog(),
    getAdminSales(page),
  ]);
  const sales = salesResult.items;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Kasir
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">
          Catat Transaksi F&amp;B
        </h1>
        <p className="mt-1 text-sm text-kaktus-muted">
          Catat pesanan dan hubungkan poin member lewat nomor HP.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Pesanan baru</CardTitle>
        </CardHeader>
        <CardContent>
          <PosForm menuItems={menuItems} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Transaksi kasir terbaru</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
              <tr>
                <th className="pb-3">Struk</th>
                <th className="pb-3">Pelanggan</th>
                <th className="pb-3">Item</th>
                <th className="pb-3">Bayar</th>
                <th className="pb-3">Total</th>
                <th className="pb-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kaktus-border">
              {sales.map((sale) => (
                <tr
                  key={sale.id}
                  className={sale.voidedAt ? "opacity-65" : undefined}
                >
                  <td className="py-3 font-mono text-xs">
                    <div className="flex items-center gap-1.5">
                      <span>{sale.receiptNumber}</span>
                      {sale.voidedAt && <Badge variant="danger">VOID</Badge>}
                    </div>
                    <span className="font-sans text-kaktus-muted">
                      {formatJakartaDate(sale.createdAt)}{" "}
                      {formatJakartaTime(sale.createdAt)}
                    </span>
                    {sale.voidReason && (
                      <p className="font-sans text-[11px] text-kaktus-danger">
                        Alasan: {sale.voidReason}
                      </p>
                    )}
                  </td>
                  <td className="py-3">
                    {sale.member?.name ?? sale.customerName ?? "Tamu"}
                    <br />
                    <span className="text-xs text-kaktus-muted">
                      {sale.customerPhone ?? "—"}
                    </span>
                  </td>
                  <td className="py-3 text-xs">
                    {sale.items
                      .map((item) => `${item.itemName} ×${item.quantity}`)
                      .join(", ")}
                  </td>
                  <td className="py-3">
                    {PAYMENT_METHOD_LABELS[sale.paymentMethod] ??
                      sale.paymentMethod}
                  </td>
                  <td
                    className={`py-3 font-semibold ${
                      sale.voidedAt ? "line-through text-kaktus-muted" : ""
                    }`}
                  >
                    {formatRupiah(sale.total)}
                  </td>
                  <td className="py-3 text-right">
                    {!sale.voidedAt ? (
                      <SaleVoidAction
                        saleId={sale.id}
                        receiptNumber={sale.receiptNumber}
                        hasMember={Boolean(sale.memberId)}
                      />
                    ) : (
                      <span className="text-xs text-kaktus-muted">Di-void</span>
                    )}
                  </td>
                </tr>
              ))}
              {!sales.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-kaktus-muted"
                  >
                    Belum ada transaksi kasir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <PaginationNav
            page={salesResult.page}
            totalPages={salesResult.totalPages}
            totalItems={salesResult.totalCount}
            makeHref={(p) => `/admin/kasir?page=${p}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
