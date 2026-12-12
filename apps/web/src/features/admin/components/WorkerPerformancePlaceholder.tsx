import { Card, CardContent } from "@/components/ui/card";

export function WorkerPerformancePlaceholder() {
  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-serif text-xl font-semibold text-kaktus-text">
          Performa Pekerja &amp; Patroli Ruangan
        </h2>
        <p className="mt-1 text-xs text-kaktus-muted">
          Pemantauan kedisiplinan jadwal, kelengkapan laporan foto, dan cakupan
          area staf.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center">
          <div className="max-w-xl space-y-2">
            <span className="inline-flex rounded-lg bg-kaktus-surface-alt px-2.5 py-1 text-xs font-medium text-kaktus-muted">
              Segera hadir
            </span>
            <h3 className="font-serif text-lg font-semibold text-kaktus-text">
              Ringkasan performa pekerja sedang disiapkan
            </h3>
            <p className="text-sm leading-relaxed text-kaktus-muted">
              Halaman ini akan menampilkan ketepatan waktu scan QR terhadap
              jadwal, tingkat kelengkapan foto kondisi ruangan, serta sebaran
              area patroli per staf begitu analisis data monitoring selesai
              dirumuskan.
            </p>
          </div>

          <div className="grid w-full gap-2.5 sm:grid-cols-3 md:w-auto md:min-w-[320px] md:grid-cols-1">
            <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-4 py-3">
              <p className="text-xs font-medium text-kaktus-text">
                Ketepatan Scan QR
              </p>
              <p className="mt-0.5 text-xs text-kaktus-muted">
                Tepat waktu vs terlambat terhadap jadwal
              </p>
            </div>
            <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-4 py-3">
              <p className="text-xs font-medium text-kaktus-text">
                Kelengkapan Foto
              </p>
              <p className="mt-0.5 text-xs text-kaktus-muted">
                Validasi foto sebelum &amp; sesudah pengecekan
              </p>
            </div>
            <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-4 py-3">
              <p className="text-xs font-medium text-kaktus-text">
                Area Patroli
              </p>
              <p className="mt-0.5 text-xs text-kaktus-muted">
                Cakupan ruangan yang diperiksa per shift
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
