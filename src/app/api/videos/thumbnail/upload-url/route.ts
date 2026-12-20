import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { createR2Client } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getThumbnailExtension,
  isAllowedThumbnailType,
  matchesThumbnailExtension,
  MAX_THUMBNAIL_SIZE,
  THUMBNAIL_EXTENSION_PATTERN,
  UUID_PATTERN,
} from "@/lib/thumbnail";

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonNoStore({ error: "Request body must be valid JSON." }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return jsonNoStore({ error: "Detail upload thumbnail wajib diisi." }, 400);
  }

  const { videoId, fileName, contentType, fileSize } = body as {
    videoId?: unknown;
    fileName?: unknown;
    contentType?: unknown;
    fileSize?: unknown;
  };

  if (typeof videoId !== "string" || !UUID_PATTERN.test(videoId)) {
    return jsonNoStore({ error: "ID video tidak valid." }, 400);
  }
  if (typeof contentType !== "string" || !isAllowedThumbnailType(contentType)) {
    return jsonNoStore({ error: "Thumbnail harus berformat JPG, PNG, atau WebP." }, 400);
  }
  if (
    typeof fileName !== "string" ||
    !fileName.trim() ||
    !THUMBNAIL_EXTENSION_PATTERN.test(fileName) ||
    !matchesThumbnailExtension(fileName, contentType)
  ) {
    return jsonNoStore({ error: "Ekstensi file thumbnail harus cocok dengan JPG, PNG, atau WebP." }, 400);
  }
  if (
    typeof fileSize !== "number" ||
    !Number.isSafeInteger(fileSize) ||
    fileSize < 1 ||
    fileSize > MAX_THUMBNAIL_SIZE
  ) {
    return jsonNoStore({ error: "Ukuran thumbnail maksimal 5 MB." }, 400);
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
      .select("id")
      .eq("id", videoId)
      .maybeSingle();
    if (videoError) {
      return jsonNoStore({ error: "Gagal memeriksa data video." }, 500);
    }
    if (!video) {
      return jsonNoStore({ error: "Video tidak ditemukan." }, 404);
    }

    const { client, bucket } = createR2Client();
    const ext = getThumbnailExtension(contentType);
    const key = `thumbnails/${videoId}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: 600 },
    );

    return jsonNoStore({ uploadUrl, thumbnailPath: `r2:${key}` });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Gagal menyiapkan upload thumbnail ke R2.";
    return jsonNoStore({ error: message }, 500);
  }
}
