export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function validateUploadedImageFile(
  file: unknown,
): { valid: true; mimeType: string } | { valid: false; error: string } {
  if (!(file instanceof File))
    return { valid: false, error: "File tidak valid." };
  if (file.size === 0) return { valid: false, error: "File kosong." };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: "Ukuran file melebihi batas maksimal 5 MB." };
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return {
      valid: false,
      error: "Format gambar tidak didukung. Gunakan JPG, PNG, atau WEBP.",
    };
  }
  return { valid: true, mimeType: file.type };
}
