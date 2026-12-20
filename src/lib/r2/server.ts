import "server-only";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { SupabaseClient } from "@supabase/supabase-js";

export function isValidR2Key(key: string): boolean {
  if (!key) return false;
  return !key.split("/").some((part) => !part || part === "." || part === "..");
}

export function extractR2KeyFromPath(path: string, bucket?: string): string | null {
  if (path.startsWith("r2:")) {
    const key = path.slice(3);
    return isValidR2Key(key) ? key : null;
  }
  if (!/^https?:\/\//i.test(path)) return null;

  let parsed: URL;
  try {
    parsed = new URL(path);
  } catch {
    return null;
  }

  const r2PublicUrl = process.env.R2_PUBLIC_URL?.trim();
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  let publicOrigin: string | null = null;
  if (r2PublicUrl) {
    try {
      publicOrigin = new URL(r2PublicUrl).origin;
    } catch {
      publicOrigin = null;
    }
  }
  const s3Origin =
    accountId && /^[a-f\d]{32}$/i.test(accountId)
      ? `https://${accountId}.r2.cloudflarestorage.com`
      : null;

  if (parsed.origin !== publicOrigin && parsed.origin !== s3Origin) {
    return null;
  }

  let key: string;
  try {
    key = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  } catch {
    return null;
  }

  if (bucket && key.startsWith(`${bucket}/`)) {
    key = key.slice(bucket.length + 1);
  }
  return isValidR2Key(key) ? key : null;
}

export async function deleteStoredThumbnail(
  supabase: SupabaseClient,
  thumbnailPath: string | null,
): Promise<void> {
  if (!thumbnailPath) return;

  if (thumbnailPath.startsWith("r2:")) {
    const key = thumbnailPath.slice(3);
    if (!isValidR2Key(key)) {
      throw new Error("Path thumbnail R2 tidak valid.");
    }
    const { client, bucket } = createR2Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }

  if (/^https?:\/\//i.test(thumbnailPath)) {
    const r2Key = extractR2KeyFromPath(thumbnailPath, process.env.R2_BUCKET_NAME);
    if (r2Key) {
      const { client, bucket } = createR2Client();
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: r2Key }));
    }
    return;
  }

  const { error } = await supabase.storage.from("thumbnails").remove([thumbnailPath]);
  if (error) {
    throw new Error(`Could not delete the video thumbnail: ${error.message}`);
  }
}

export function createR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    const missing = [
      !accountId && "R2_ACCOUNT_ID",
      !accessKeyId && "R2_ACCESS_KEY_ID",
      !secretAccessKey && "R2_SECRET_ACCESS_KEY",
      !bucket && "R2_BUCKET_NAME",
    ].filter(Boolean);
    throw new Error(`Cloudflare R2 configuration is missing: ${missing.join(", ")}.`);
  }
  if (!/^[a-f\d]{32}$/i.test(accountId)) {
    throw new Error("R2_ACCOUNT_ID must be the 32-character Cloudflare Account ID, not an endpoint URL or bucket name.");
  }

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client, bucket };
}
