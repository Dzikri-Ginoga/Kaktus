import { google } from "googleapis";
import { Readable } from "node:stream";

function getDriveClient() {
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );
  if (!folderId || !clientEmail || !privateKey)
    throw new Error("Google Drive belum dikonfigurasi.");

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/drive"],
  });
  return { drive: google.drive({ version: "v3", auth }), folderId };
}

export async function uploadMonitoringPhoto(file: File, workerId: string) {
  const { drive, folderId } = getDriveClient();
  const bytes = Buffer.from(await file.arrayBuffer());
  const extension =
    file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const created = await drive.files.create({
    requestBody: {
      name: `monitoring-${workerId}-${Date.now()}.${extension}`,
      parents: [folderId],
      mimeType: file.type,
    },
    media: { mimeType: file.type, body: Readable.from(bytes) },
    fields: "id",
    supportsAllDrives: true,
  });
  if (!created.data.id)
    throw new Error("Google Drive tidak memberikan ID file.");
  return created.data.id;
}

export async function retryUploadMonitoringPhoto(
  file: File,
  workerId: string,
  maxAttempts = 3,
): Promise<string> {
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await uploadMonitoringPhoto(file, workerId);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxAttempts) {
        const delayMs = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastError ?? new Error("Upload gagal setelah 3 percobaan.");
}

export async function readMonitoringPhoto(fileId: string) {
  const { drive } = getDriveClient();
  const metadata = await drive.files.get({
    fileId,
    fields: "mimeType,name",
    supportsAllDrives: true,
  });
  const result = await drive.files.get(
    { fileId, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" },
  );
  return {
    mimeType: metadata.data.mimeType ?? "application/octet-stream",
    body: Buffer.from(result.data as ArrayBuffer),
  };
}
