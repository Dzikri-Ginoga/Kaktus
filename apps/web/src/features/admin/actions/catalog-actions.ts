"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  ALLOWED_ROOM_PHOTO_MIME,
  deleteRoomPhotoIfManaged,
  MAX_ROOM_PHOTO_BYTES,
  uploadRoomPhotoBuffer,
} from "@/lib/room-photo-storage";
import { voidSaleService } from "@/features/admin/services/catalog-service";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN) {
    throw new Error("Akses admin diperlukan.");
  }
  return session.user.id;
}

function revalidateCatalogPaths() {
  revalidateTag("catalog-master");
  revalidatePath("/");
  revalidatePath("/menu");
  revalidatePath("/reservasi");
  revalidatePath("/admin/menu");
  revalidatePath("/admin/ruangan");
  revalidatePath("/admin/kasir");
  revalidatePath("/admin/reservasi");
}

// ---------------------------------------------------------------------------
// MENU ITEM CRUD (tanpa hapus permanen)
// ---------------------------------------------------------------------------

const menuItemSchema = z.object({
  name: z.string().trim().min(2, "Nama menu minimal 2 karakter.").max(120),
  category: z.string().trim().min(2, "Kategori wajib diisi.").max(60),
  price: z.coerce.number().int().nonnegative("Harga tidak boleh negatif."),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(500).optional(),
});

export async function createMenuItemAction(
  input: z.input<typeof menuItemSchema>,
) {
  await requireAdmin();
  const parsed = menuItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data menu tidak valid.",
    };
  }

  try {
    await db.menuItem.create({
      data: {
        name: parsed.data.name,
        category: parsed.data.category.toUpperCase(),
        price: parsed.data.price,
        description: parsed.data.description || null,
        imageUrl: parsed.data.imageUrl || null,
        isAvailable: true,
      },
    });
    revalidateCatalogPaths();
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal menambah menu.",
    };
  }
}

export async function updateMenuItemAction(
  input: z.input<typeof menuItemSchema> & { id: string },
) {
  await requireAdmin();
  const parsed = menuItemSchema
    .extend({ id: z.string().min(1) })
    .safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data menu tidak valid.",
    };
  }

  try {
    await db.menuItem.update({
      where: { id: parsed.data.id },
      data: {
        name: parsed.data.name,
        category: parsed.data.category.toUpperCase(),
        price: parsed.data.price,
        description: parsed.data.description || null,
        ...(parsed.data.imageUrl !== undefined
          ? { imageUrl: parsed.data.imageUrl || null }
          : {}),
      },
    });
    revalidateCatalogPaths();
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal mengubah menu.",
    };
  }
}

export async function toggleMenuItemAvailableAction(input: {
  id: string;
  isAvailable: boolean;
}) {
  await requireAdmin();
  const parsed = z
    .object({ id: z.string().min(1), isAvailable: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: "Data tidak valid." };
  }

  await db.menuItem.update({
    where: { id: parsed.data.id },
    data: { isAvailable: parsed.data.isAvailable },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

// ---------------------------------------------------------------------------
// PAKET F&B CRUD (tanpa hapus permanen)
// ---------------------------------------------------------------------------

const fnbPackageSchema = z.object({
  name: z.string().trim().min(2, "Nama paket minimal 2 karakter.").max(120),
  description: z.string().trim().max(300).optional(),
  menuNotes: z.string().trim().max(600).optional(),
  pricePerPerson: z.coerce
    .number()
    .int()
    .nonnegative("Harga per orang tidak boleh negatif."),
});

export async function createFnbPackageAction(
  input: z.input<typeof fnbPackageSchema>,
) {
  await requireAdmin();
  const parsed = fnbPackageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data paket F&B tidak valid.",
    };
  }

  try {
    await db.fnbPackage.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        menuNotes: parsed.data.menuNotes || null,
        pricePerPerson: parsed.data.pricePerPerson,
        isActive: true,
      },
    });
    revalidateCatalogPaths();
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal menambah paket F&B.",
    };
  }
}

export async function updateFnbPackageAction(
  input: z.input<typeof fnbPackageSchema> & { id: string },
) {
  await requireAdmin();
  const parsed = fnbPackageSchema
    .extend({ id: z.string().min(1) })
    .safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data paket F&B tidak valid.",
    };
  }

  try {
    await db.fnbPackage.update({
      where: { id: parsed.data.id },
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        menuNotes: parsed.data.menuNotes || null,
        pricePerPerson: parsed.data.pricePerPerson,
      },
    });
    revalidateCatalogPaths();
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal mengubah paket F&B.",
    };
  }
}

export async function toggleFnbPackageActiveAction(input: {
  id: string;
  isActive: boolean;
}) {
  await requireAdmin();
  const parsed = z
    .object({ id: z.string().min(1), isActive: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: "Data tidak valid." };
  }

  await db.fnbPackage.update({
    where: { id: parsed.data.id },
    data: { isActive: parsed.data.isActive },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

// ---------------------------------------------------------------------------
// ADD-ON CRUD (tanpa hapus permanen)
// ---------------------------------------------------------------------------

const addonSchema = z.object({
  name: z.string().trim().min(2, "Nama add-on minimal 2 karakter.").max(120),
  price: z.coerce.number().int().nonnegative("Harga tidak boleh negatif."),
  description: z.string().trim().max(400).optional(),
});

export async function createAddonAction(input: z.input<typeof addonSchema>) {
  await requireAdmin();
  const parsed = addonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data add-on tidak valid.",
    };
  }

  await db.addon.create({
    data: {
      name: parsed.data.name,
      price: parsed.data.price,
      description: parsed.data.description || null,
      isActive: true,
    },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

export async function updateAddonAction(
  input: z.input<typeof addonSchema> & { id: string },
) {
  await requireAdmin();
  const parsed = addonSchema.extend({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data add-on tidak valid.",
    };
  }

  await db.addon.update({
    where: { id: parsed.data.id },
    data: {
      name: parsed.data.name,
      price: parsed.data.price,
      description: parsed.data.description || null,
    },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

export async function toggleAddonActiveAction(input: {
  id: string;
  isActive: boolean;
}) {
  await requireAdmin();
  const parsed = z
    .object({ id: z.string().min(1), isActive: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: "Data tidak valid." };
  }

  await db.addon.update({
    where: { id: parsed.data.id },
    data: { isActive: parsed.data.isActive },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

// ---------------------------------------------------------------------------
// RUANGAN UPDATE & UPLOAD/HAPUS FOTO (tanpa hapus permanen ruangan)
// ---------------------------------------------------------------------------

const updateRoomSchema = z.object({
  id: z.string().min(1),
  hourlyRate: z.coerce
    .number()
    .int()
    .nonnegative("Tarif per jam tidak boleh negatif."),
  capacity: z.coerce.number().int().min(0).max(500),
  maxGuestCount: z.coerce.number().int().min(1).max(500).nullable().optional(),
  isActive: z.boolean(),
  description: z.string().trim().max(500).optional(),
});

export async function updateRoomAction(
  input: z.input<typeof updateRoomSchema>,
) {
  await requireAdmin();
  const parsed = updateRoomSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data ruangan tidak valid.",
    };
  }

  await db.room.update({
    where: { id: parsed.data.id },
    data: {
      hourlyRate: parsed.data.hourlyRate,
      capacity: parsed.data.capacity,
      maxGuestCount: parsed.data.maxGuestCount ?? null,
      isActive: parsed.data.isActive,
      description: parsed.data.description || null,
    },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

export async function uploadRoomPhotoAction(formData: FormData) {
  await requireAdmin();
  const roomId = String(formData.get("roomId") ?? "").trim();
  const makePrimary = formData.get("makePrimary") === "true";
  const file = formData.get("file");

  if (!roomId || !(file instanceof File)) {
    return {
      success: false as const,
      error: "Ruangan dan file foto wajib diisi.",
    };
  }
  if (!ALLOWED_ROOM_PHOTO_MIME.has(file.type)) {
    return {
      success: false as const,
      error: "Tipe foto harus JPG, PNG, atau WEBP.",
    };
  }
  if (file.size === 0 || file.size > MAX_ROOM_PHOTO_BYTES) {
    return {
      success: false as const,
      error: "Ukuran foto maksimal 5 MB.",
    };
  }

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: { id: true, imageUrl: true, images: true },
  });
  if (!room) {
    return { success: false as const, error: "Ruangan tidak ditemukan." };
  }

  try {
    // Upload ke Supabase Storage dilakukan di luar transaksi database
    const bytes = Buffer.from(await file.arrayBuffer());
    const uploadedUrl = await uploadRoomPhotoBuffer(bytes, file.type, room.id);

    const nextImages = [...room.images, uploadedUrl];
    const nextPrimary =
      makePrimary || !room.imageUrl ? uploadedUrl : room.imageUrl;

    await db.room.update({
      where: { id: room.id },
      data: {
        images: nextImages,
        imageUrl: nextPrimary,
      },
    });

    revalidateCatalogPaths();
    return { success: true as const, url: uploadedUrl };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Upload foto ruangan gagal.",
    };
  }
}

export async function setPrimaryRoomPhotoAction(input: {
  roomId: string;
  photoUrl: string;
}) {
  await requireAdmin();
  const room = await db.room.findUnique({
    where: { id: input.roomId },
    select: { id: true, images: true },
  });
  if (!room || !room.images.includes(input.photoUrl)) {
    return { success: false as const, error: "Foto tidak ditemukan." };
  }

  await db.room.update({
    where: { id: room.id },
    data: { imageUrl: input.photoUrl },
  });
  revalidateCatalogPaths();
  return { success: true as const };
}

export async function deleteRoomPhotoAction(input: {
  roomId: string;
  photoUrl: string;
}) {
  await requireAdmin();
  const room = await db.room.findUnique({
    where: { id: input.roomId },
    select: { id: true, imageUrl: true, images: true },
  });
  if (!room) {
    return { success: false as const, error: "Ruangan tidak ditemukan." };
  }

  const nextImages = room.images.filter((url) => url !== input.photoUrl);
  const nextPrimary =
    room.imageUrl === input.photoUrl ? (nextImages[0] ?? null) : room.imageUrl;

  await db.room.update({
    where: { id: room.id },
    data: {
      images: nextImages,
      imageUrl: nextPrimary,
    },
  });

  // Hapus objek di Supabase di luar transaksi DB (best-effort)
  await deleteRoomPhotoIfManaged(input.photoUrl).catch(() => undefined);

  revalidateCatalogPaths();
  return { success: true as const };
}

// ---------------------------------------------------------------------------
// VOID TRANSAKSI KASIR
// ---------------------------------------------------------------------------

const voidSaleSchema = z.object({
  saleId: z.string().min(1),
  reason: z.string().trim().min(3, "Alasan void minimal 3 karakter.").max(300),
});

export async function voidSaleAction(input: z.input<typeof voidSaleSchema>) {
  const adminId = await requireAdmin();
  const parsed = voidSaleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data void tidak valid.",
    };
  }

  try {
    const res = await voidSaleService({
      saleId: parsed.data.saleId,
      adminId,
      reason: parsed.data.reason,
    });
    revalidatePath("/admin/kasir");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin/member");
    revalidatePath("/profil");
    return { success: true as const, ...res };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal melakukan void.",
    };
  }
}
