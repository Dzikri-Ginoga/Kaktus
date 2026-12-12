import Link from "next/link";

export function PaginationNav({
  page,
  totalPages,
  totalItems,
  makeHref,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  makeHref: (targetPage: number) => string;
}) {
  if (totalPages <= 1) {
    return <p className="text-xs text-kaktus-muted">Total {totalItems} data</p>;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
      <p className="text-kaktus-muted">
        Halaman {page} dari {totalPages} ({totalItems} data)
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link
            href={makeHref(page - 1)}
            className="rounded-lg border border-kaktus-border px-3 py-1.5 hover:bg-kaktus-surface-hover"
          >
            Sebelumnya
          </Link>
        ) : (
          <span className="rounded-lg border border-kaktus-border/50 px-3 py-1.5 text-kaktus-muted/60">
            Sebelumnya
          </span>
        )}
        {page < totalPages ? (
          <Link
            href={makeHref(page + 1)}
            className="rounded-lg border border-kaktus-border px-3 py-1.5 hover:bg-kaktus-surface-hover"
          >
            Berikutnya
          </Link>
        ) : (
          <span className="rounded-lg border border-kaktus-border/50 px-3 py-1.5 text-kaktus-muted/60">
            Berikutnya
          </span>
        )}
      </div>
    </div>
  );
}
