import { db } from "@/lib/db";
import { MenuAndFnbCrudPanel } from "@/features/admin/components/MenuAndFnbCrudPanel";
import { PaginationNav } from "@/components/shared/PaginationNav";

const PAGE_SIZE = 20;

export default async function AdminMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ menuPage?: string; pkgPage?: string; q?: string }>;
}) {
  const params = await searchParams;
  const menuPage = Math.max(1, Number(params.menuPage) || 1);
  const pkgPage = Math.max(1, Number(params.pkgPage) || 1);
  const query = params.q?.trim() || "";

  const menuWhere = query
    ? {
        OR: [
          { name: { contains: query, mode: "insensitive" as const } },
          { category: { contains: query, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [menuItems, menuTotal, fnbPackages, pkgTotal] = await Promise.all([
    db.menuItem.findMany({
      where: menuWhere,
      orderBy: [{ isAvailable: "desc" }, { category: "asc" }, { name: "asc" }],
      skip: (menuPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        description: true,
        isAvailable: true,
      },
    }),
    db.menuItem.count({ where: menuWhere }),
    db.fnbPackage.findMany({
      orderBy: [{ isActive: "desc" }, { pricePerPerson: "asc" }],
      skip: (pkgPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        description: true,
        menuNotes: true,
        pricePerPerson: true,
        isActive: true,
      },
    }),
    db.fnbPackage.count(),
  ]);

  const menuPages = Math.max(1, Math.ceil(menuTotal / PAGE_SIZE));
  const pkgPages = Math.max(1, Math.ceil(pkgTotal / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
            Katalog
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold">
            Menu & Paket F&B
          </h1>
          <p className="mt-1 text-sm text-kaktus-muted">
            Kelola menu kasir dan paket F&B reservasi tanpa menghapus data lama.
          </p>
        </div>
        <form className="flex gap-2">
          <input
            name="q"
            defaultValue={query}
            placeholder="Cari nama/kategori menu..."
            className="h-10 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text"
          />
          <button className="h-10 rounded-xl bg-kaktus-surface-hover px-4 text-xs font-semibold">
            Cari
          </button>
        </form>
      </header>

      <MenuAndFnbCrudPanel menuItems={menuItems} fnbPackages={fnbPackages} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-kaktus-border p-3">
          <p className="text-xs font-semibold text-kaktus-muted">
            Navigasi Halaman Menu
          </p>
          <PaginationNav
            page={menuPage}
            totalPages={menuPages}
            totalItems={menuTotal}
            makeHref={(p) =>
              `/admin/menu?menuPage=${p}&pkgPage=${pkgPage}${query ? `&q=${encodeURIComponent(query)}` : ""}`
            }
          />
        </div>
        <div className="rounded-xl border border-kaktus-border p-3">
          <p className="text-xs font-semibold text-kaktus-muted">
            Navigasi Halaman Paket F&B
          </p>
          <PaginationNav
            page={pkgPage}
            totalPages={pkgPages}
            totalItems={pkgTotal}
            makeHref={(p) =>
              `/admin/menu?menuPage=${menuPage}&pkgPage=${p}${query ? `&q=${encodeURIComponent(query)}` : ""}`
            }
          />
        </div>
      </div>
    </div>
  );
}
