"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Power, Star, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  createAddonAction,
  deleteRoomPhotoAction,
  setPrimaryRoomPhotoAction,
  toggleAddonActiveAction,
  updateAddonAction,
  updateRoomAction,
  uploadRoomPhotoAction,
} from "@/features/admin/actions/catalog-actions";
import { formatRupiah } from "@/lib/money";

interface RoomRow {
  id: string;
  slug: string;
  name: string;
  areaFloor: string;
  capacity: number;
  maxGuestCount: number | null;
  hourlyRate: number;
  description: string | null;
  imageUrl: string | null;
  images: string[];
  isBookable: boolean;
  isActive: boolean;
}

interface AddonRow {
  id: string;
  name: string;
  price: number;
  description: string | null;
  isActive: boolean;
}

/**
 * Mengompres/memperkecil foto ruangan di client sebelum diupload (maks lebar 1600px, JPEG 0.82).
 */
async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxW = 1600;
    const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outType, 0.82),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: outType });
  } catch {
    return file;
  }
}

export function RoomAndAddonCrudPanel({
  rooms,
  addons,
}: {
  rooms: RoomRow[];
  addons: AddonRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Room edit state
  const [editingRoom, setEditingRoom] = useState<RoomRow | null>(null);
  const [rRate, setRRate] = useState("0");
  const [rCap, setRCap] = useState("0");
  const [rMaxGuest, setRMaxGuest] = useState("");
  const [rDesc, setRDesc] = useState("");
  const [rActive, setRActive] = useState(true);

  // Addon form state
  const [editingAddonId, setEditingAddonId] = useState<string | null>(null);
  const [aName, setAName] = useState("");
  const [aPrice, setAPrice] = useState("0");
  const [aDesc, setADesc] = useState("");

  // Confirm dialogs
  const [deletePhotoTarget, setDeletePhotoTarget] = useState<{
    roomId: string;
    photoUrl: string;
  } | null>(null);
  const [toggleAddonTarget, setToggleAddonTarget] = useState<AddonRow | null>(
    null,
  );

  const openEditRoom = (room: RoomRow) => {
    setEditingRoom(room);
    setRRate(String(room.hourlyRate));
    setRCap(String(room.capacity));
    setRMaxGuest(room.maxGuestCount ? String(room.maxGuestCount) : "");
    setRDesc(room.description ?? "");
    setRActive(room.isActive);
  };

  const submitRoomEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateRoomAction({
        id: editingRoom.id,
        hourlyRate: Number(rRate),
        capacity: Number(rCap),
        maxGuestCount: rMaxGuest ? Number(rMaxGuest) : null,
        isActive: rActive,
        description: rDesc,
      });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: `Ruangan "${editingRoom.name}" diperbarui (booking lama tidak berubah).`,
      });
      setEditingRoom(null);
      router.refresh();
    });
  };

  const handlePhotoUpload = async (
    roomId: string,
    file: File | undefined,
    makePrimary: boolean,
  ) => {
    if (!file) return;
    setFeedback(null);
    const compressed = await compressImageFile(file);
    const fd = new FormData();
    fd.append("roomId", roomId);
    fd.append("makePrimary", String(makePrimary));
    fd.append("file", compressed);

    startTransition(async () => {
      const res = await uploadRoomPhotoAction(fd);
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({ type: "ok", text: "Foto ruangan berhasil diunggah." });
      router.refresh();
    });
  };

  const submitAddon = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = editingAddonId
        ? await updateAddonAction({
            id: editingAddonId,
            name: aName,
            price: Number(aPrice),
            description: aDesc,
          })
        : await createAddonAction({
            name: aName,
            price: Number(aPrice),
            description: aDesc,
          });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: editingAddonId
          ? "Add-on diperbarui."
          : "Add-on baru ditambahkan.",
      });
      setEditingAddonId(null);
      setAName("");
      setAPrice("0");
      setADesc("");
      router.refresh();
    });
  };

  return (
    <div className="space-y-7">
      {feedback && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            feedback.type === "ok"
              ? "border-kaktus-green/40 bg-kaktus-green-tint text-kaktus-green"
              : "border-kaktus-danger/40 bg-kaktus-danger-dark text-kaktus-danger"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* EDIT ROOM MODAL / CARD */}
      {editingRoom && (
        <Card className="border-kaktus-green/50">
          <CardHeader>
            <CardTitle>Ubah Ruangan: {editingRoom.name}</CardTitle>
            <p className="text-xs text-kaktus-muted">
              Perubahan tarif tidak mengubah total reservasi lama.
            </p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={submitRoomEdit}
              className="grid gap-3 md:grid-cols-5 items-end"
            >
              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Tarif / jam (Rp)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={rRate}
                  onChange={(e) => setRRate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Kapasitas Normal
                </label>
                <Input
                  type="number"
                  min={0}
                  value={rCap}
                  onChange={(e) => setRCap(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Maks Tamu (Opsional)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={rMaxGuest}
                  onChange={(e) => setRMaxGuest(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Status Ruangan
                </label>
                <select
                  value={rActive ? "active" : "inactive"}
                  onChange={(e) => setRActive(e.target.value === "active")}
                  className="h-11 w-full rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm"
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={pending} className="flex-1">
                  Simpan
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditingRoom(null)}
                >
                  Batal
                </Button>
              </div>
              <div className="md:col-span-5">
                <Input
                  placeholder="Deskripsi ruangan"
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                />
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ROOMS LIST + PHOTO MANAGEMENT */}
      <div className="grid gap-4 md:grid-cols-2">
        {rooms.map((room) => {
          const allPhotos = Array.from(
            new Set(
              [room.imageUrl, ...room.images].filter((x): x is string =>
                Boolean(x),
              ),
            ),
          );
          return (
            <Card key={room.id}>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle>{room.name}</CardTitle>
                    <Badge variant={room.isActive ? "success" : "danger"}>
                      {room.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-kaktus-muted">
                    {room.areaFloor} · Kapasitas {room.capacity}
                    {room.maxGuestCount
                      ? ` (maks ${room.maxGuestCount})`
                      : ""}{" "}
                    · {formatRupiah(room.hourlyRate)}/jam
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => openEditRoom(room)}
                >
                  <Pencil className="mr-1 h-3 w-3" />
                  Ubah
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {allPhotos.map((photoUrl) => {
                    const isPrimary = room.imageUrl === photoUrl;
                    return (
                      <div
                        key={photoUrl}
                        className="group relative overflow-hidden rounded-lg border border-kaktus-border bg-kaktus-surface-alt"
                      >
                        <div className="relative h-20 w-full">
                          <Image
                            src={encodeURI(photoUrl)}
                            alt={room.name}
                            fill
                            sizes="160px"
                            unoptimized={!photoUrl.startsWith("/")}
                            className="object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 p-1 text-[10px]">
                          <button
                            type="button"
                            disabled={pending || isPrimary}
                            onClick={() => {
                              setFeedback(null);
                              startTransition(async () => {
                                const res = await setPrimaryRoomPhotoAction({
                                  roomId: room.id,
                                  photoUrl,
                                });
                                if (!res.success) {
                                  setFeedback({
                                    type: "err",
                                    text:
                                      res.error ??
                                      "Gagal menetapkan foto utama.",
                                  });
                                  return;
                                }
                                setFeedback({
                                  type: "ok",
                                  text: "Foto utama ruangan diperbarui.",
                                });
                                router.refresh();
                              });
                            }}
                            className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 ${
                              isPrimary
                                ? "text-kaktus-green font-semibold"
                                : "text-kaktus-muted hover:text-kaktus-text"
                            }`}
                          >
                            <Star className="h-2.5 w-2.5" />
                            {isPrimary ? "Utama" : "Jadikan Utama"}
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() =>
                              setDeletePhotoTarget({
                                roomId: room.id,
                                photoUrl,
                              })
                            }
                            className="rounded p-0.5 text-kaktus-danger hover:bg-kaktus-danger-dark"
                            aria-label="Hapus foto"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kaktus-border pt-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-kaktus-border px-3 py-1.5 text-xs hover:bg-kaktus-surface-hover">
                    <Upload className="h-3.5 w-3.5 text-kaktus-green" />
                    <span>Upload Foto (JPG/PNG/WEBP, maks 5MB)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={pending}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handlePhotoUpload(
                          room.id,
                          file,
                          allPhotos.length === 0,
                        );
                      }}
                    />
                  </label>
                  <a
                    href={`/api/admin/qr-codes?roomId=${room.id}`}
                    className="text-xs font-semibold text-kaktus-green hover:underline"
                  >
                    Unduh QR ruangan
                  </a>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ADD-ON CRUD */}
      <Card>
        <CardHeader>
          <CardTitle>
            {editingAddonId ? "Ubah Add-on" : "Tambah Add-on Fasilitas"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={submitAddon} className="grid gap-3 md:grid-cols-4">
            <Input
              placeholder="Nama add-on"
              value={aName}
              onChange={(e) => setAName(e.target.value)}
              required
            />
            <Input
              type="number"
              min={0}
              placeholder="Harga (Rp)"
              value={aPrice}
              onChange={(e) => setAPrice(e.target.value)}
              required
            />
            <Input
              placeholder="Deskripsi (opsional)"
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="flex-1">
                <Plus className="mr-1 h-3.5 w-3.5" />
                {editingAddonId ? "Simpan" : "Tambah"}
              </Button>
              {editingAddonId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setEditingAddonId(null);
                    setAName("");
                    setAPrice("0");
                    setADesc("");
                  }}
                >
                  Batal
                </Button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
                <tr>
                  <th className="pb-2 font-medium">Nama Add-on</th>
                  <th className="pb-2 font-medium">Harga</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kaktus-border">
                {addons.map((addon) => (
                  <tr key={addon.id}>
                    <td className="py-2.5">
                      <p className="font-medium">{addon.name}</p>
                      {addon.description && (
                        <p className="text-xs text-kaktus-muted">
                          {addon.description}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5">{formatRupiah(addon.price)}</td>
                    <td className="py-2.5">
                      <Badge variant={addon.isActive ? "success" : "danger"}>
                        {addon.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingAddonId(addon.id);
                          setAName(addon.name);
                          setAPrice(String(addon.price));
                          setADesc(addon.description ?? "");
                        }}
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={addon.isActive ? "danger" : "primary"}
                        disabled={pending}
                        onClick={() => setToggleAddonTarget(addon)}
                      >
                        <Power className="mr-1 h-3 w-3" />
                        {addon.isActive ? "Nonaktifkan" : "Aktifkan"}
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
        open={Boolean(deletePhotoTarget)}
        title="Hapus Foto Ruangan?"
        description="Foto akan dihapus dari galeri ruangan. Jika ini foto utama, sistem otomatis memilih foto lain sebagai foto utama."
        confirmLabel="Ya, Hapus Foto"
        variant="danger"
        loading={pending}
        onCancel={() => setDeletePhotoTarget(null)}
        onConfirm={() => {
          if (!deletePhotoTarget) return;
          const target = deletePhotoTarget;
          setDeletePhotoTarget(null);
          startTransition(async () => {
            const res = await deleteRoomPhotoAction(target);
            if (!res.success) {
              setFeedback({ type: "err", text: res.error });
              return;
            }
            setFeedback({ type: "ok", text: "Foto ruangan dihapus." });
            router.refresh();
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(toggleAddonTarget)}
        title={`${toggleAddonTarget?.isActive ? "Nonaktifkan" : "Aktifkan"} Add-on "${toggleAddonTarget?.name ?? ""}"?`}
        description="Add-on nonaktif tidak dapat dipilih di reservasi baru, tetapi tetap tampil pada riwayat reservasi lama."
        confirmLabel="Ya, Ubah Status"
        variant={toggleAddonTarget?.isActive ? "danger" : "primary"}
        loading={pending}
        onCancel={() => setToggleAddonTarget(null)}
        onConfirm={() => {
          if (!toggleAddonTarget) return;
          const target = toggleAddonTarget;
          setToggleAddonTarget(null);
          startTransition(async () => {
            const res = await toggleAddonActiveAction({
              id: target.id,
              isActive: !target.isActive,
            });
            if (!res.success) {
              setFeedback({ type: "err", text: res.error });
              return;
            }
            setFeedback({ type: "ok", text: "Status add-on diperbarui." });
            router.refresh();
          });
        }}
      />
    </div>
  );
}
