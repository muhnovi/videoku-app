import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { createR2Client, deleteStoredThumbnail, isValidR2Key } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  detectImageMimeFromBytes,
  isAllowedThumbnailType,
  MAX_THUMBNAIL_SIZE,
  UUID_PATTERN,
} from "@/lib/thumbnail";

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

async function safeDeleteR2Object(key: string) {
  try {
    const { client, bucket } = createR2Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (error) {
    console.error("[videos/thumbnail/commit] Failed to roll back uploaded thumbnail:", error);
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonNoStore({ error: "Request body must be valid JSON." }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return jsonNoStore({ error: "Data thumbnail wajib diisi." }, 400);
  }

  const { videoId, thumbnailPath } = body as {
    videoId?: unknown;
    thumbnailPath?: unknown;
  };

  if (typeof videoId !== "string" || !UUID_PATTERN.test(videoId)) {
    return jsonNoStore({ error: "ID video tidak valid." }, 400);
  }
  if (typeof thumbnailPath !== "string" || !thumbnailPath.startsWith("r2:")) {
    return jsonNoStore({ error: "Path thumbnail tidak valid." }, 400);
  }

  const newKey = thumbnailPath.slice(3);
  if (!isValidR2Key(newKey) || !newKey.startsWith(`thumbnails/${videoId}/`)) {
    return jsonNoStore({ error: "Path thumbnail tidak sesuai dengan video ini." }, 400);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return jsonNoStore({ error: "Masuk sebagai administrator untuk mengubah thumbnail." }, 401);
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .single();
    if (profileError) {
      return jsonNoStore({ error: "Gagal memverifikasi akses administrator." }, 500);
    }
    if (profile.role !== "admin") {
      return jsonNoStore({ error: "Hanya administrator yang dapat mengubah thumbnail." }, 403);
    }

    const { data: video, error: videoError } = await supabase
      .from("videos")
      .select("id,thumbnail_path")
      .eq("id", videoId)
      .maybeSingle();
    if (videoError) {
      return jsonNoStore({ error: "Gagal memuat data video." }, 500);
    }
    if (!video) {
      await safeDeleteR2Object(newKey);
      return jsonNoStore({ error: "Video tidak ditemukan." }, 404);
    }

    const { client, bucket } = createR2Client();

    // Server-side validation: confirm object exists, size <= 5 MB, and content type is allowed.
    let headResult;
    try {
      headResult = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: newKey }));
    } catch {
      return jsonNoStore({ error: "File thumbnail belum tersedia di Cloudflare R2. Coba unggah ulang." }, 400);
    }

    const contentLength = headResult.ContentLength ?? 0;
    const declaredType = headResult.ContentType?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (contentLength < 1 || contentLength > MAX_THUMBNAIL_SIZE) {
      await safeDeleteR2Object(newKey);
      return jsonNoStore({ error: "Ukuran thumbnail maksimal 5 MB." }, 400);
    }
    if (!isAllowedThumbnailType(declaredType)) {
      await safeDeleteR2Object(newKey);
      return jsonNoStore({ error: "Thumbnail harus berformat JPG, PNG, atau WebP." }, 400);
    }

    // Verify file magic bytes match the declared image format.
    const rangeResult = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: newKey, Range: "bytes=0-15" }),
    );
    const headerBytes = rangeResult.Body ? await rangeResult.Body.transformToByteArray() : new Uint8Array();
    const detectedType = detectImageMimeFromBytes(headerBytes);
    if (!detectedType || detectedType !== declaredType) {
      await safeDeleteR2Object(newKey);
      return jsonNoStore({ error: "Isi file tidak cocok dengan format gambar JPG, PNG, atau WebP." }, 400);
    }

    const previousThumbnailPath = video.thumbnail_path;

    // Update DB first so the old thumbnail is never deleted if the DB update fails.
    const { error: updateError } = await supabase
      .from("videos")
      .update({ thumbnail_path: thumbnailPath, updated_at: new Date().toISOString() })
      .eq("id", videoId)
      .select("id")
      .single();
    if (updateError) {
      await safeDeleteR2Object(newKey);
      return jsonNoStore({ error: `Gagal menyimpan thumbnail ke database: ${updateError.message}` }, 500);
    }

    // Best-effort cleanup of the old thumbnail ONLY after DB update succeeded.
    if (previousThumbnailPath && previousThumbnailPath !== thumbnailPath) {
      try {
        await deleteStoredThumbnail(supabase, previousThumbnailPath);
      } catch (cleanupError) {
        console.error("[videos/thumbnail/commit] Failed to delete previous thumbnail:", cleanupError);
      }
    }

    return jsonNoStore({ success: true, thumbnailPath });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Gagal menyimpan thumbnail baru.";
    return jsonNoStore({ error: message }, 500);
  }
}
