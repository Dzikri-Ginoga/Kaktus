import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="w-full max-w-[390px] space-y-4 text-center">
        <p className="font-serif text-5xl font-semibold text-kaktus-green">
          404
        </p>
        <h2 className="font-serif text-xl font-semibold">
          Halaman tidak ditemukan
        </h2>
        <p className="text-xs text-kaktus-muted">
          Tautan mungkin sudah berubah atau tidak tersedia.
        </p>
        <Link
          href="/"
          className="inline-flex h-12 items-center justify-center rounded-xl bg-kaktus-green-solid px-5 text-sm font-semibold text-kaktus-green-ink"
        >
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}
