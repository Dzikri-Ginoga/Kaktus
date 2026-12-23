import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readMonitoringPhoto as readDrivePhoto } from "@/lib/google-drive";

const SUPABASE_REFERENCE_PREFIX = "sb:";
let client: SupabaseClient | null = null;

function getSupabase() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase Storage belum dikonfigurasi.");
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

export function getMonitoringBucket() {
  const bucket = process.env.SUPABASE_BUCKET;
  if (!bucket) throw new Error("SUPABASE_BUCKET belum dikonfigurasi.");
  return bucket;
}

export function isSupabasePhotoReference(reference: string) {
  return reference.startsWith(SUPABASE_REFERENCE_PREFIX);
}

export function getSupabaseObjectKey(reference: string) {
  if (!isSupabasePhotoReference(reference)) return null;
  return reference.slice(SUPABASE_REFERENCE_PREFIX.length);
}

export async function uploadMonitoringPhotoBuffer(
  bytes: Buffer,
  mimeType: string,
  workerId: string,
  photoHash?: string,
) {
  const bucket = getMonitoringBucket();
  const extension =
    mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1] || "jpg";
  const prefix = photoHash ? `sha-${photoHash}-` : "";
  const objectKey = `monitoring/${workerId}/${prefix}${randomUUID()}.${extension}`;
  const { error } = await getSupabase()
    .storage.from(bucket)
    .upload(objectKey, bytes, {
      contentType: mimeType,
      upsert: false,
    });
  if (error) throw new Error(`Upload Supabase gagal: ${error.message}`);
  return `${SUPABASE_REFERENCE_PREFIX}${objectKey}`;
}

export async function uploadMonitoringPhoto(file: File, workerId: string) {
  const bytes = Buffer.from(await file.arrayBuffer());
  return uploadMonitoringPhotoBuffer(bytes, file.type, workerId);
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function inferImageMimeType(
  objectKey: string,
  rawType?: string | null,
): string {
  const normalized = rawType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalized === "image/jpg") return "image/jpeg";
  if (ALLOWED_IMAGE_MIME_TYPES.has(normalized)) return normalized;

  const lowerKey = objectKey.toLowerCase();
  if (lowerKey.endsWith(".jpg") || lowerKey.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lowerKey.endsWith(".png")) {
    return "image/png";
  }
  if (lowerKey.endsWith(".webp")) {
    return "image/webp";
  }
  return normalized || "image/jpeg";
}

export async function readMonitoringPhoto(reference: string) {
  const objectKey = getSupabaseObjectKey(reference);
  if (!objectKey) return readDrivePhoto(reference);

  const { data, error } = await getSupabase()
    .storage.from(getMonitoringBucket())
    .download(objectKey);
  if (error) throw new Error(`Baca foto Supabase gagal: ${error.message}`);
  return {
    mimeType: inferImageMimeType(objectKey, data.type),
    body: Buffer.from(await data.arrayBuffer()),
  };
}

export async function uploadMonitoringPhotoBytes(
  bytes: Buffer,
  mimeType: string,
  objectKey: string,
) {
  const { error } = await getSupabase()
    .storage.from(getMonitoringBucket())
    .upload(objectKey, bytes, { contentType: mimeType, upsert: true });
  if (error) throw new Error(`Upload Supabase gagal: ${error.message}`);
}

export async function deleteMonitoringPhoto(reference: string) {
  const objectKey = getSupabaseObjectKey(reference);
  if (!objectKey) return;
  const { error } = await getSupabase()
    .storage.from(getMonitoringBucket())
    .remove([objectKey]);
  if (error) throw new Error(`Hapus foto Supabase gagal: ${error.message}`);
}

export function isPhotoOwnedBy(reference: string, workerId: string) {
  const objectKey = getSupabaseObjectKey(reference);
  if (!objectKey) return false;
  return objectKey.startsWith(`monitoring/${workerId}/`);
}
