import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { createR2Client, deleteStoredThumbnail, isValidR2Key } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/thumbnail";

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

  if (
    typeof body !== "object" ||
    body === null ||
    !("videoId" in body) ||
    typeof body.videoId !== "string" ||
    !UUID_PATTERN.test(body.videoId)
  ) {
    return jsonNoStore({ error: "ID video tidak valid." }, 400);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return jsonNoStore({ error: "Masuk sebagai administrator untuk menghapus video." }, 401);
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
      return jsonNoStore({ error: "Hanya administrator yang dapat menghapus video." }, 403);
    }

    const { data: video, error: videoError } = await supabase
      .from("videos")
      .select("id,storage_path,thumbnail_path")
      .eq("id", body.videoId)
      .maybeSingle();
    if (videoError) {
      return jsonNoStore({ error: "Gagal memuat data video untuk dihapus." }, 500);
    }
    if (!video) {
      return jsonNoStore({ error: "Video tidak ditemukan." }, 404);
    }

    if (video.storage_path.startsWith("r2:")) {
      const key = video.storage_path.slice(3);
      if (!isValidR2Key(key)) {
        return jsonNoStore({ error: "Path file video tidak valid." }, 400);
      }
      const { client, bucket } = createR2Client();
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } else {
      const { error: storageError } = await supabase.storage.from("videos").remove([video.storage_path]);
      if (storageError) {
        return jsonNoStore({ error: `Gagal menghapus file video: ${storageError.message}` }, 500);
      }
    }

    if (video.thumbnail_path) {
      await deleteStoredThumbnail(supabase, video.thumbnail_path);
    }

    const { error: deleteError } = await supabase.from("videos").delete().eq("id", video.id);
    if (deleteError) {
      return jsonNoStore({ error: `Gagal menghapus data video: ${deleteError.message}` }, 500);
    }

    return jsonNoStore({ success: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Video gagal dihapus.";
    return jsonNoStore({ error: message }, 500);
  }
}
