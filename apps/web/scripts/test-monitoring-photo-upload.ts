import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

function loadEnvFile(filePath: string) {
  let contents: string;
  try {
    contents = readFileSync(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/,
    );
    if (!match || process.env[match[1]] !== undefined) continue;
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
      if (match[2].startsWith('"')) value = value.replace(/\\n/g, "\n");
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    process.env[match[1]] = value;
  }
}

const workingDirectory = process.cwd();
const appDirectory =
  path.basename(workingDirectory) === "web"
    ? workingDirectory
    : path.resolve(workingDirectory, "apps/web");
loadEnvFile(path.resolve(appDirectory, ".env"));
loadEnvFile(path.resolve(workingDirectory, ".env"));

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.SUPABASE_BUCKET;
  if (!url || !key || !bucket)
    throw new Error("Supabase Storage belum dikonfigurasi.");

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const objectKey = `monitoring/upload-test/${randomUUID()}.png`;
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=",
    "base64",
  );
  let uploaded = false;

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(objectKey, bytes, {
        contentType: "image/png",
        upsert: false,
      });
    if (error) throw new Error(`Upload Supabase gagal: ${error.message}`);
    uploaded = true;

    const { data, error: downloadError } = await supabase.storage
      .from(bucket)
      .download(objectKey);
    if (downloadError)
      throw new Error(`Download verifikasi gagal: ${downloadError.message}`);
    const downloaded = Buffer.from(await data.arrayBuffer());
    if (!downloaded.equals(bytes))
      throw new Error("Verifikasi gagal: isi file berbeda.");

    console.log("Upload dan download berhasil.");
  } finally {
    if (uploaded) {
      const { error } = await supabase.storage.from(bucket).remove([objectKey]);
      if (error)
        throw new Error(`Pembersihan objek uji gagal: ${error.message}`);
      console.log("Objek uji berhasil dihapus.");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Tes upload gagal.");
  process.exitCode = 1;
});
