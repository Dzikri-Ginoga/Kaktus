const DEFAULT_MAX_WIDTH = 1280;
const DEFAULT_TARGET_BYTES = 900 * 1024; // 900 KB (comfortably under Next.js/Vercel limits)
const QUALITY_STEPS = [0.82, 0.7, 0.58, 0.45];

const SUPPORTED_PASSTHROUGH_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          "Gagal membaca file gambar. Pastikan file berupa foto yang valid.",
        ),
      );
    };
    img.src = objectUrl;
  });
}

export async function compressImageForUpload(
  file: File,
  options?: { maxWidth?: number; targetBytes?: number },
): Promise<File> {
  const maxWidth = options?.maxWidth ?? DEFAULT_MAX_WIDTH;
  const targetBytes = options?.targetBytes ?? DEFAULT_TARGET_BYTES;

  // Already a small, supported image format — no need to re-encode
  if (
    SUPPORTED_PASSTHROUGH_TYPES.has(file.type) &&
    file.size > 0 &&
    file.size <= targetBytes
  ) {
    return file;
  }

  const img = await loadImageFromFile(file);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  if (!naturalWidth || !naturalHeight) {
    throw new Error("Dimensi gambar tidak valid.");
  }

  const scale = Math.min(1, maxWidth / naturalWidth);
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pemrosesan gambar.");
  }
  ctx.drawImage(img, 0, 0, width, height);

  let bestBlob: Blob | null = null;
  for (const quality of QUALITY_STEPS) {
    const blob = await canvasToJpegBlob(canvas, quality);
    if (!blob) continue;
    bestBlob = blob;
    if (blob.size <= targetBytes) break;
  }

  if (!bestBlob) {
    throw new Error("Gagal mengompresi foto. Coba ambil atau pilih foto lain.");
  }

  const baseName =
    file.name.replace(/\.[^.]+$/, "") || `monitoring-${Date.now()}`;
  return new File([bestBlob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}
