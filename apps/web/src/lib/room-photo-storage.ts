import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const ROOM_PHOTO_PREFIX = "rooms/";
export const ROOM_PHOTO_PUBLIC_ROUTE = "/api/rooms/photo/";
export const MAX_ROOM_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_ROOM_PHOTO_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

let client: SupabaseClient | null = null;

function getSupabase() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase Storage belum dikonfigurasi.");
  }
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

function getBucket() {
  const bucket = process.env.SUPABASE_BUCKET;
  if (!bucket) throw new Error("SUPABASE_BUCKET belum dikonfigurasi.");
  return bucket;
}

/**
 * Memvalidasi segmen path untuk endpoint publik /api/rooms/photo/[...key].
 * Hanya mengizinkan prefix "rooms/" dan menolak path traversal atau akses ke folder lain (seperti "monitoring/").
 */
export function validateRoomPhotoPath(
  segments: string[] | undefined | null,
): string | null {
  if (!segments || segments.length < 2) return null;

  const cleaned: string[] = [];
  for (const raw of segments) {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (
      !decoded ||
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("..") ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("\0")
    ) {
      return null;
    }
    cleaned.push(decoded);
  }

  const joined = cleaned.join("/");
  if (!joined.startsWith(ROOM_PHOTO_PREFIX)) {
    return null;
  }
  if (!/^[a-zA-Z0-9/_\-.]+$/.test(joined)) {
    return null;
  }
  return joined;
}

export function extractRoomPhotoObjectKey(urlOrPath: string): string | null {
  if (!urlOrPath.startsWith(ROOM_PHOTO_PUBLIC_ROUTE)) return null;
  const rest = urlOrPath.slice(ROOM_PHOTO_PUBLIC_ROUTE.length);
  return validateRoomPhotoPath(rest.split("/"));
}

export async function uploadRoomPhotoBuffer(
  bytes: Buffer,
  mimeType: string,
  roomId: string,
): Promise<string> {
  if (!ALLOWED_ROOM_PHOTO_MIME.has(mimeType)) {
    throw new Error("Tipe file harus JPG, PNG, atau WEBP.");
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ROOM_PHOTO_BYTES) {
    throw new Error("Ukuran foto maksimal 5 MB.");
  }

  const ext =
    mimeType === "image/jpeg"
      ? "jpg"
      : mimeType === "image/png"
        ? "png"
        : "webp";
  const safeRoomId = roomId.replace(/[^a-zA-Z0-9_-]/g, "");
  const objectKey = `${ROOM_PHOTO_PREFIX}${safeRoomId}/${randomUUID()}.${ext}`;

  const { error } = await getSupabase()
    .storage.from(getBucket())
    .upload(objectKey, bytes, {
      contentType: mimeType,
      upsert: false,
    });
  if (error) {
    throw new Error(`Upload foto ruangan gagal: ${error.message}`);
  }
  return `${ROOM_PHOTO_PUBLIC_ROUTE}${objectKey}`;
}

export async function readRoomPhoto(objectKey: string) {
  const { data, error } = await getSupabase()
    .storage.from(getBucket())
    .download(objectKey);
  if (error || !data) {
    throw new Error("Foto ruangan tidak ditemukan.");
  }
  return {
    mimeType: data.type || "image/jpeg",
    body: Buffer.from(await data.arrayBuffer()),
  };
}

export async function deleteRoomPhotoIfManaged(urlOrPath: string) {
  const objectKey = extractRoomPhotoObjectKey(urlOrPath);
  if (!objectKey) return;
  await getSupabase().storage.from(getBucket()).remove([objectKey]);
}
