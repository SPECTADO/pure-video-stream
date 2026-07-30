import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { Client } from "minio";
import { env } from "./env";

function parseEndpoint(url: string): { endPoint: string; port: number; useSSL: boolean } {
  const parsed = new URL(url);
  return {
    endPoint: parsed.hostname,
    port: Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80)),
    useSSL: parsed.protocol === "https:",
  };
}

export const minioClient = new Client({
  ...parseEndpoint(env.s3Endpoint),
  accessKey: env.s3AccessKey,
  secretKey: env.s3SecretKey,
});

export async function statObjectSize(bucket: string, key: string): Promise<number> {
  const stat = await minioClient.statObject(bucket, key);
  return stat.size;
}

export async function downloadObject(bucket: string, key: string, destPath: string): Promise<void> {
  await minioClient.fGetObject(bucket, key, destPath);
}

export async function getDirectorySizeBytes(dir: string): Promise<number> {
  const files = await walk(dir);
  const sizes = await Promise.all(files.map(async (f) => (await stat(f)).size));
  return sizes.reduce((a, b) => a + b, 0);
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const full = join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    }),
  );
  return files.flat();
}

/** Uploads every file under `localDir` to `bucket` under `keyPrefix`,
 * preserving the relative directory structure, with bounded concurrency
 * (many small .ts segment files benefit from parallel upload). */
export async function uploadDirectory(bucket: string, localDir: string, keyPrefix: string, concurrency = 8): Promise<void> {
  const files = await walk(localDir);
  let cursor = 0;
  async function worker() {
    while (cursor < files.length) {
      const index = cursor++;
      const filePath = files[index];
      const relPath = relative(localDir, filePath).split(sep).join("/");
      const objectKey = `${keyPrefix}${relPath}`;
      const { size } = await stat(filePath);
      await minioClient.putObject(bucket, objectKey, createReadStream(filePath), size);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));
}

export async function removePrefix(bucket: string, prefix: string): Promise<void> {
  const names: string[] = [];
  const stream = minioClient.listObjectsV2(bucket, prefix, true);
  await new Promise<void>((resolve, reject) => {
    stream.on("data", (obj) => {
      if (obj.name) names.push(obj.name);
    });
    stream.on("end", () => resolve());
    stream.on("error", reject);
  });
  if (names.length > 0) {
    await minioClient.removeObjects(bucket, names);
  }
}
