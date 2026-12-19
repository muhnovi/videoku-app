import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { createR2Client } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    !("folderId" in body) ||
    typeof body.folderId !== "string" ||
    !UUID_PATTERN.test(body.folderId)
  ) {
    return jsonNoStore({ error: "ID folder tidak valid." }, 400);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return jsonNoStore({ error: "Masuk sebagai administrator untuk menghapus folder." }, 401);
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
      return jsonNoStore({ error: "Hanya administrator yang dapat menghapus folder." }, 403);
    }

    const { data: folder, error: folderError } = await supabase
      .from("folders")
      .select("id,name,thumbnail_path")
      .eq("id", body.folderId)
      .maybeSingle();
    if (folderError) {
      return jsonNoStore({ error: "Gagal memuat data folder." }, 500);
    }
    if (!folder) {
      return jsonNoStore({ error: "Folder tidak ditemukan." }, 404);
    }

    // Safe delete strategy (a): reject deletion when folder still contains videos.
    const { count, error: countError } = await supabase
      .from("videos")
      .select("id", { count: "exact", head: true })
      .eq("folder_id", folder.id);
    if (countError) {
      return jsonNoStore({ error: "Gagal memeriksa isi folder." }, 500);
    }
    if ((count ?? 0) > 0) {
      return jsonNoStore(
        {
          error: `Folder masih berisi ${count} video. Pindahkan atau hapus videonya dulu sebelum menghapus folder.`,
          videoCount: count,
        },
        409,
      );
    }

    const { error: deleteError } = await supabase
      .from("folders")
      .delete()
      .eq("id", folder.id);
    if (deleteError) {
      return jsonNoStore({ error: `Gagal menghapus folder: ${deleteError.message}` }, 500);
    }

    // Best-effort cover cleanup: failures are logged but must not fail folder deletion.
    if (folder.thumbnail_path) {
      try {
        if (folder.thumbnail_path.startsWith("r2:")) {
          const key = folder.thumbnail_path.slice(3);
          if (key && !key.split("/").some((part: string) => !part || part === "." || part === "..")) {
            const { client, bucket } = createR2Client();
            await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
          }
        } else if (!/^https?:\/\//i.test(folder.thumbnail_path)) {
          const { error: storageError } = await supabase.storage
            .from("folders")
            .remove([folder.thumbnail_path]);
          if (storageError) {
            console.error("[folders/delete] Failed to remove folder cover from Supabase Storage:", storageError.message);
          }
        }
      } catch (cleanupCause) {
        console.error("[folders/delete] Folder cover cleanup failed:", cleanupCause);
      }
    }

    return jsonNoStore({ success: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Folder tidak dapat dihapus.";
    return jsonNoStore({ error: message }, 500);
  }
}
