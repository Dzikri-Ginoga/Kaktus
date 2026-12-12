"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  createFnbPackageAction,
  createMenuItemAction,
  toggleFnbPackageActiveAction,
  toggleMenuItemAvailableAction,
  updateFnbPackageAction,
  updateMenuItemAction,
} from "@/features/admin/actions/catalog-actions";
import { formatRupiah } from "@/lib/money";

interface MenuRow {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string | null;
  isAvailable: boolean;
}

interface FnbPackageRow {
  id: string;
  name: string;
  description: string | null;
  menuNotes: string | null;
  pricePerPerson: number;
  isActive: boolean;
}

export function MenuAndFnbCrudPanel({
  menuItems,
  fnbPackages,
}: {
  menuItems: MenuRow[];
  fnbPackages: FnbPackageRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Menu form state (create/edit)
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [mName, setMName] = useState("");
  const [mCategory, setMCategory] = useState("MAIN_COURSE");
  const [mPrice, setMPrice] = useState("0");
  const [mDesc, setMDesc] = useState("");

  // Paket F&B form state (create/edit)
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("0");
  const [pDesc, setPDesc] = useState("");
  const [pNotes, setPNotes] = useState("");

  // Confirm toggle dialog
  const [toggleTarget, setToggleTarget] = useState<
    { kind: "menu"; row: MenuRow } | { kind: "pkg"; row: FnbPackageRow } | null
  >(null);

  const resetMenuForm = () => {
    setEditingMenuId(null);
    setMName("");
    setMCategory("MAIN_COURSE");
    setMPrice("0");
    setMDesc("");
  };

  const resetPkgForm = () => {
    setEditingPkgId(null);
    setPName("");
    setPPrice("0");
    setPDesc("");
    setPNotes("");
  };

  const submitMenu = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = editingMenuId
        ? await updateMenuItemAction({
            id: editingMenuId,
            name: mName,
            category: mCategory,
            price: Number(mPrice),
            description: mDesc,
          })
        : await createMenuItemAction({
            name: mName,
            category: mCategory,
            price: Number(mPrice),
            description: mDesc,
          });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: editingMenuId ? "Menu diperbarui." : "Menu baru ditambahkan.",
      });
      resetMenuForm();
      router.refresh();
    });
  };

  const submitPkg = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = editingPkgId
        ? await updateFnbPackageAction({
            id: editingPkgId,
            name: pName,
            pricePerPerson: Number(pPrice),
            description: pDesc,
            menuNotes: pNotes,
          })
        : await createFnbPackageAction({
            name: pName,
            pricePerPerson: Number(pPrice),
            description: pDesc,
            menuNotes: pNotes,
          });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: editingPkgId
          ? "Paket F&B diperbarui (transaksi lama tidak berubah)."
          : "Paket F&B baru ditambahkan.",
      });
      resetPkgForm();
      router.refresh();
    });
  };

  const executeToggle = () => {
    if (!toggleTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res =
        toggleTarget.kind === "menu"
          ? await toggleMenuItemAvailableAction({
              id: toggleTarget.row.id,
              isAvailable: !toggleTarget.row.isAvailable,
            })
          : await toggleFnbPackageActiveAction({
              id: toggleTarget.row.id,
              isActive: !toggleTarget.row.isActive,
            });
      setToggleTarget(null);
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({ type: "ok", text: "Status item diperbarui." });
      router.refresh();
    });
  };

  return (
    <div className="space-y-7">
      {feedback && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            feedback.type === "ok"
              ? "border-kaktus-green/40 bg-[#132219] text-kaktus-green"
              : "border-kaktus-danger/40 bg-kaktus-danger-dark text-kaktus-danger"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* MENU SECTION */}
      <Card>
        <CardHeader>
          <CardTitle>
            {editingMenuId ? "Ubah Menu" : "Tambah Menu Baru"}
          </CardTitle>
          <p className="text-xs text-kaktus-muted">
            Perubahan harga tidak memengaruhi transaksi POS lama. Menu nonaktif
            tidak bisa dipilih di kasir.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitMenu} className="grid gap-3 md:grid-cols-5">
            <Input
              placeholder="Nama menu"
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              required
            />
            <Input
              placeholder="Kategori (MAIN_COURSE, CLASSIC, ...)"
              value={mCategory}
              onChange={(e) => setMCategory(e.target.value)}
              required
            />
            <Input
              type="number"
              min={0}
              placeholder="Harga (Rp)"
              value={mPrice}
              onChange={(e) => setMPrice(e.target.value)}
              required
            />
            <Input
              placeholder="Deskripsi (opsional)"
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="flex-1">
                <Plus className="mr-1 h-3.5 w-3.5" />
                {editingMenuId ? "Simpan" : "Tambah"}
              </Button>
              {editingMenuId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetMenuForm}
                >
                  Batal
                </Button>
              )}
            </div>
          </form>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
                <tr>
                  <th className="pb-2 font-medium">Nama</th>
                  <th className="pb-2 font-medium">Kategori</th>
                  <th className="pb-2 font-medium">Harga</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kaktus-border">
                {menuItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5">
                      <p className="font-medium">{item.name}</p>
                      {item.description && (
                        <p className="text-xs text-kaktus-muted">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 text-xs text-kaktus-muted">
                      {item.category}
                    </td>
                    <td className="py-2.5">{formatRupiah(item.price)}</td>
                    <td className="py-2.5">
                      <Badge variant={item.isAvailable ? "success" : "danger"}>
                        {item.isAvailable ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingMenuId(item.id);
                          setMName(item.name);
                          setMCategory(item.category);
                          setMPrice(String(item.price));
                          setMDesc(item.description ?? "");
                        }}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={item.isAvailable ? "danger" : "primary"}
                        disabled={pending}
                        onClick={() =>
                          setToggleTarget({ kind: "menu", row: item })
                        }
                      >
                        <Power className="mr-1 h-3 w-3" />
                        {item.isAvailable ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* PAKET F&B SECTION */}
      <Card>
        <CardHeader>
          <CardTitle>
            {editingPkgId ? "Ubah Paket F&B" : "Tambah Paket F&B"}
          </CardTitle>
          <p className="text-xs text-kaktus-muted">
            Harga per orang otomatis dipakai saat admin menambah paket ke
            reservasi.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitPkg} className="grid gap-3 md:grid-cols-5">
            <Input
              placeholder="Nama paket"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              required
            />
            <Input
              type="number"
              min={0}
              placeholder="Harga / orang (Rp)"
              value={pPrice}
              onChange={(e) => setPPrice(e.target.value)}
              required
            />
            <Input
              placeholder="Deskripsi singkat"
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
            />
            <Input
              placeholder="Catatan pilihan menu"
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="flex-1">
                <Plus className="mr-1 h-3.5 w-3.5" />
                {editingPkgId ? "Simpan" : "Tambah"}
              </Button>
              {editingPkgId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetPkgForm}
                >
                  Batal
                </Button>
              )}
            </div>
          </form>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
                <tr>
                  <th className="pb-2 font-medium">Nama Paket</th>
                  <th className="pb-2 font-medium">Harga / Orang</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kaktus-border">
                {fnbPackages.map((pkg) => (
                  <tr key={pkg.id}>
                    <td className="py-2.5">
                      <p className="font-medium">{pkg.name}</p>
                      <p className="text-xs text-kaktus-muted">
                        {pkg.menuNotes ?? pkg.description ?? "-"}
                      </p>
                    </td>
                    <td className="py-2.5">
                      {formatRupiah(pkg.pricePerPerson)}
                    </td>
                    <td className="py-2.5">
                      <Badge variant={pkg.isActive ? "success" : "danger"}>
                        {pkg.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingPkgId(pkg.id);
                          setPName(pkg.name);
                          setPPrice(String(pkg.pricePerPerson));
                          setPDesc(pkg.description ?? "");
                          setPNotes(pkg.menuNotes ?? "");
                        }}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={pkg.isActive ? "danger" : "primary"}
                        disabled={pending}
                        onClick={() =>
                          setToggleTarget({ kind: "pkg", row: pkg })
                        }
                      >
                        <Power className="mr-1 h-3 w-3" />
                        {pkg.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.kind === "menu"
            ? `${toggleTarget.row.isAvailable ? "Nonaktifkan" : "Aktifkan"} Menu "${toggleTarget.row.name}"?`
            : `${toggleTarget?.row.isActive ? "Nonaktifkan" : "Aktifkan"} Paket "${toggleTarget?.row.name ?? ""}"?`
        }
        description="Item nonaktif tidak dapat dipilih untuk transaksi baru, namun tetap tampil pada riwayat transaksi lama."
        confirmLabel="Ya, Ubah Status"
        variant={
          (toggleTarget?.kind === "menu" && toggleTarget.row.isAvailable) ||
          (toggleTarget?.kind === "pkg" && toggleTarget.row.isActive)
            ? "danger"
            : "primary"
        }
        loading={pending}
        onCancel={() => setToggleTarget(null)}
        onConfirm={executeToggle}
      />
    </div>
  );
}
