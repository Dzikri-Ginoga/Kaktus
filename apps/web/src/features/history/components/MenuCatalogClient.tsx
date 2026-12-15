"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { MenuItemArtwork } from "@/components/shared/MenuItemArtwork";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatRupiah } from "@/lib/money";

export interface CatalogMenuItem {
  id: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  imageUrl: string | null;
}

function formatCategoryLabel(category: string): string {
  return category.replaceAll("_", " ");
}

export function MenuCatalogClient({
  menuItems,
  initialCategory,
}: {
  menuItems: CatalogMenuItem[];
  initialCategory?: string;
}) {
  const categories = useMemo(
    () => Array.from(new Set(menuItems.map((m) => m.category))),
    [menuItems],
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of menuItems) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [menuItems]);

  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (initialCategory === "all") return "all";
    if (initialCategory && categories.includes(initialCategory)) {
      return initialCategory;
    }
    return categories[0] ?? "all";
  });
  const [searchQuery, setSearchQuery] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;
  const showAll = selectedCategory === "all" || isSearching;

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (isSearching) {
        const matchName = item.name.toLowerCase().includes(normalizedQuery);
        const matchDesc = (item.description ?? "")
          .toLowerCase()
          .includes(normalizedQuery);
        const matchCat = formatCategoryLabel(item.category)
          .toLowerCase()
          .includes(normalizedQuery);
        return matchName || matchDesc || matchCat;
      }
      if (selectedCategory === "all") return true;
      return item.category === selectedCategory;
    });
  }, [menuItems, isSearching, normalizedQuery, selectedCategory]);

  const visibleCategories = useMemo(() => {
    if (isSearching) {
      return Array.from(new Set(filteredItems.map((m) => m.category)));
    }
    if (selectedCategory === "all") return categories;
    return selectedCategory ? [selectedCategory] : [];
  }, [isSearching, filteredItems, selectedCategory, categories]);

  return (
    <>
      <div className="space-y-3 md:col-span-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
              Menu Kaktus
            </h1>
            <p className="text-xs text-kaktus-muted">
              Pemesanan langsung di kasir
            </p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-kaktus-muted" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari menu"
              aria-label="Cari menu"
              className="h-10 pl-9 pr-9 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-kaktus-muted hover:text-kaktus-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Kategori */}
        {categories.length > 0 && !isSearching && (
          <div className="-mx-6 flex flex-nowrap items-center gap-2 overflow-x-auto px-6 pb-1 pt-1 md:mx-0 md:flex-wrap md:px-0">
            {categories.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-kaktus-green-active text-kaktus-text font-semibold"
                      : "bg-kaktus-surface border border-kaktus-border text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface-hover"
                  }`}
                >
                  {formatCategoryLabel(category)} (
                  {categoryCounts.get(category) ?? 0})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === "all"
                  ? "bg-kaktus-green-active text-kaktus-text font-semibold"
                  : "bg-kaktus-surface border border-kaktus-border text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface-hover"
              }`}
            >
              Semua ({menuItems.length})
            </button>
          </div>
        )}
      </div>

      {/* Categories & Menu Items */}
      {visibleCategories.length === 0 ? (
        <div className="rounded-xl border border-kaktus-border bg-kaktus-surface p-6 text-center md:col-span-2">
          <p className="text-sm font-medium text-kaktus-text">
            Menu &ldquo;{searchQuery}&rdquo; tidak ditemukan
          </p>
          <p className="mt-1 text-xs text-kaktus-muted">
            Coba kata kunci lain atau hapus pencarian untuk melihat semua menu.
          </p>
        </div>
      ) : (
        visibleCategories.map((category) => {
          const items = filteredItems.filter((m) => m.category === category);
          return (
            <section
              key={category}
              className={`space-y-3 ${!showAll ? "md:col-span-2" : ""}`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-kaktus-text">
                  {formatCategoryLabel(category)}
                </h2>
                <Badge variant="muted">{items.length} item</Badge>
              </div>

              <div
                className={
                  !showAll ? "grid gap-2.5 md:grid-cols-2" : "space-y-2.5"
                }
              >
                {items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/menu/${item.id}`}
                    className="block"
                  >
                    <Card className="hover:bg-kaktus-surface-hover transition-colors">
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="relative h-14 w-14 overflow-hidden rounded-[12px] bg-kaktus-surface-hover flex items-center justify-center shrink-0">
                            <MenuItemArtwork
                              id={item.id}
                              name={item.name}
                              category={item.category}
                              imageUrl={item.imageUrl}
                              sizes="56px"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-serif text-sm font-semibold text-kaktus-text truncate">
                              {item.name}
                            </p>
                            {item.description && (
                              <p className="text-xs text-kaktus-muted line-clamp-1">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-kaktus-text shrink-0">
                          {formatRupiah(item.price)}
                        </span>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          );
        })
      )}
    </>
  );
}
