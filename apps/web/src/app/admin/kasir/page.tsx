import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PosForm } from "@/features/admin/components/PosForm";
import {
  getAdminPosCatalog,
  getAdminSales,
} from "@/features/admin/queries/admin-queries";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { formatRupiah } from "@/lib/money";

export default async function AdminKasirPage() {
  const [{ menuItems }, sales] = await Promise.all([
    getAdminPosCatalog(),
    getAdminSales(),
  ]);
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Kasir
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">POS minuman</h1>
        <p className="mt-1 text-sm text-kaktus-muted">
          Harga dihitung ulang di server. Member terhubung lewat nomor HP.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Pesanan baru</CardTitle>
        </CardHeader>
        <CardContent>
          <PosForm
            menuItems={menuItems.map(({ id, name, category, price }) => ({
              id,
              name,
              category,
              price,
            }))}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Transaksi kasir terbaru</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
              <tr>
                <th className="pb-3">Struk</th>
                <th className="pb-3">Pelanggan</th>
                <th className="pb-3">Item</th>
                <th className="pb-3">Bayar</th>
                <th className="pb-3">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kaktus-border">
              {sales.map((sale) => (
                <tr key={sale.id}>
                  <td className="py-3 font-mono text-xs">
                    {sale.receiptNumber}
                    <br />
                    <span className="font-sans text-kaktus-muted">
                      {formatJakartaDate(sale.createdAt)}{" "}
                      {formatJakartaTime(sale.createdAt)}
                    </span>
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
                  <td className="py-3">{sale.paymentMethod}</td>
                  <td className="py-3 font-semibold">
                    {formatRupiah(sale.total)}
                  </td>
                </tr>
              ))}
              {!sales.length && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-kaktus-muted"
                  >
                    Belum ada transaksi kasir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
