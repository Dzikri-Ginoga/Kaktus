import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readMonitoringPhoto } from "../src/lib/google-drive";

function loadEnvFile(filePath: string) {
  let contents: string;
  try {
    contents = require("node:fs").readFileSync(filePath, "utf8") as string;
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

const BUCKET = process.env.SUPABASE_BUCKET;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const MANIFEST_PATH = path.resolve(
  process.cwd(),
  ".local-monitoring-photo-migration.json",
);
const FIELDS = ["photoUrl", "beforePhotoUrl", "afterPhotoUrl"] as const;
type PhotoField = (typeof FIELDS)[number];
type MigrationEntry = {
  source: string;
  objectKey: string;
  mimeType: string;
  sha256: string;
  verified: boolean;
};
type Manifest = {
  createdAt: string;
  updatedAt: string;
  references: Record<string, MigrationEntry>;
};

function required(value: string | undefined, label: string): string {
  if (!value) throw new Error(`${label} belum dikonfigurasi.`);
  return value;
}

function digest(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function readManifest(): Promise<Manifest | null> {
  try {
    return JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as Manifest;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeManifest(manifest: Manifest) {
  manifest.updatedAt = new Date().toISOString();
  const temporaryPath = `${MANIFEST_PATH}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(manifest, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  const { rename } = await import("node:fs/promises");
  await rename(temporaryPath, MANIFEST_PATH);
}

async function collectReferences(db: PrismaClient) {
  const reports = await db.monitoringReport.findMany({
    select: {
      id: true,
      photoUrl: true,
      beforePhotoUrl: true,
      afterPhotoUrl: true,
    },
    orderBy: { id: "asc" },
  });
  const references = new Set<string>();
  for (const report of reports) {
    for (const field of FIELDS) {
      const value = report[field];
      if (value && !value.startsWith("sb:")) references.add(value);
    }
  }
  return { reports, references };
}

async function getPrivateStorage() {
  const supabase = createClient(
    required(SUPABASE_URL, "SUPABASE_URL"),
    required(SUPABASE_SECRET_KEY, "SUPABASE_SECRET_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const bucket = required(BUCKET, "SUPABASE_BUCKET");
  const { data, error } = await supabase.storage.getBucket(bucket);
  if (error) throw new Error(`Supabase bucket check failed: ${error.message}`);
  if (data.public)
    throw new Error("Monitoring evidence bucket must be private.");
  return { supabase, bucket };
}

async function prepare() {
  const db = new PrismaClient();
  try {
    const { supabase, bucket } = await getPrivateStorage();
    const { references } = await collectReferences(db);
    const manifest = (await readManifest()) ?? {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      references: {},
    };
    const missing = [...references].filter(
      (source) => !manifest.references[source]?.verified,
    );
    console.log(`Unique Drive objects pending: ${missing.length}`);

    for (const source of missing) {
      const photo = await readMonitoringPhoto(source);
      const hash = digest(photo.body);
      const extension =
        photo.mimeType === "image/jpeg"
          ? "jpg"
          : photo.mimeType === "image/png"
            ? "png"
            : photo.mimeType === "image/webp"
              ? "webp"
              : null;
      if (!extension)
        throw new Error(`Unsupported MIME type for source ${source}.`);
      const objectKey = `monitoring/migrated/${hash}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(objectKey, photo.body, {
          contentType: photo.mimeType,
          upsert: true,
        });
      if (uploadError)
        throw new Error(
          `Upload failed for source ${source}: ${uploadError.message}`,
        );

      const { data, error: downloadError } = await supabase.storage
        .from(bucket)
        .download(objectKey);
      if (downloadError)
        throw new Error(
          `Verification download failed for ${source}: ${downloadError.message}`,
        );
      const uploadedHash = digest(Buffer.from(await data.arrayBuffer()));
      if (uploadedHash !== hash)
        throw new Error(`Checksum mismatch for source ${source}.`);

      manifest.references[source] = {
        source,
        objectKey,
        mimeType: photo.mimeType,
        sha256: hash,
        verified: true,
      };
      await writeManifest(manifest);
      console.log(
        `Verified migration object ${hash.slice(0, 12)} (${extension}).`,
      );
    }

    const { references: latestReferences } = await collectReferences(db);
    const stale = [...latestReferences].filter(
      (source) => !manifest.references[source]?.verified,
    );
    if (stale.length)
      throw new Error(
        `${stale.length} new Drive references appeared during upload phase; rerun prepare.`,
      );
    console.log(
      `PREPARE COMPLETE. Manifest saved locally. Do not remove Drive files.`,
    );
  } finally {
    await db.$disconnect();
  }
}

async function apply() {
  const db = new PrismaClient();
  try {
    const manifest = await readManifest();
    if (!manifest)
      throw new Error("Migration manifest missing; run prepare first.");
    const { reports, references } = await collectReferences(db);
    for (const source of references) {
      if (!manifest.references[source]?.verified)
        throw new Error(
          `Unverified source remains: ${source}. Run prepare first.`,
        );
    }

    const { supabase, bucket } = await getPrivateStorage();

    for (const [source, entry] of Object.entries(manifest.references)) {
      const { data, error } = await supabase.storage
        .from(bucket)
        .download(entry.objectKey);
      if (error)
        throw new Error(
          `Pre-cutover verification failed for ${entry.sha256}: ${error.message}`,
        );
      if (digest(Buffer.from(await data.arrayBuffer())) !== entry.sha256)
        throw new Error(`Pre-cutover checksum mismatch for ${entry.sha256}.`);
      if (entry.source !== source) throw new Error("Manifest source mismatch.");
    }

    for (let index = 0; index < reports.length; index += 100) {
      const batch = reports.slice(index, index + 100);
      await db.$transaction(
        batch.flatMap((report) => {
          const data: Partial<Record<PhotoField, string>> = {};
          for (const field of FIELDS) {
            const source = report[field];
            if (!source || source.startsWith("sb:")) continue;
            const entry = manifest.references[source];
            if (!entry?.verified)
              throw new Error(`Unverified source remains: ${source}.`);
            data[field] = `sb:${entry.objectKey}`;
          }
          return Object.keys(data).length
            ? [db.monitoringReport.update({ where: { id: report.id }, data })]
            : [];
        }),
      );
      console.log(
        `Updated references ${Math.min(index + batch.length, reports.length)}/${reports.length}.`,
      );
    }

    console.log(
      "APPLY COMPLETE. Drive source files were retained for rollback.",
    );
  } finally {
    await db.$disconnect();
  }
}

async function checkReadiness() {
  const { bucket } = await getPrivateStorage();
  const db = new PrismaClient();
  try {
    const { _count: reports } = await db.monitoringReport.aggregate({
      _count: { _all: true },
    });
    const counts = await db.monitoringReport.findMany({
      select: { photoUrl: true, beforePhotoUrl: true, afterPhotoUrl: true },
    });
    const refs = Object.fromEntries(
      FIELDS.map((field) => [
        field,
        {
          total: counts.filter((report) => report[field] !== null).length,
          legacy: counts.filter(
            (report) =>
              report[field] !== null && !report[field]?.startsWith("sb:"),
          ).length,
          supabase: counts.filter((report) => report[field]?.startsWith("sb:"))
            .length,
        },
      ]),
    );
    console.log(
      JSON.stringify(
        {
          database: "reachable",
          reports,
          bucket,
          private: true,
          references: refs,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.$disconnect();
  }
}

async function verify() {
  const db = new PrismaClient();
  try {
    const reports = await db.monitoringReport.findMany({
      select: { photoUrl: true, beforePhotoUrl: true, afterPhotoUrl: true },
    });
    const summary = Object.fromEntries(
      FIELDS.map((field) => [
        field,
        {
          total: reports.filter((report) => report[field] !== null).length,
          supabase: reports.filter((report) => report[field]?.startsWith("sb:"))
            .length,
          legacy: reports.filter(
            (report) =>
              report[field] !== null && !report[field]?.startsWith("sb:"),
          ).length,
        },
      ]),
    );
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await db.$disconnect();
  }
}

async function main() {
  await mkdir(path.dirname(MANIFEST_PATH), { recursive: true });
  const command = process.argv[2];
  if (command === "check") return checkReadiness();
  if (command === "prepare") return prepare();
  if (command === "apply") return apply();
  if (command === "verify") return verify();
  throw new Error(
    "Usage: tsx scripts/migrate-monitoring-photos.ts <prepare|apply|verify>",
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
});
