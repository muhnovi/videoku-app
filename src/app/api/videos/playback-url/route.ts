import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { createR2Client } from "@/lib/r2/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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
    !("videoId" in body) ||
    typeof body.videoId !== "string" ||
    !UUID_PATTERN.test(body.videoId)
  ) {
    return jsonNoStore({ error: "A valid video ID is required." }, 400);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData } = await supabase.auth.getUser();

    let isAdmin = false;
    if (userData.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userData.user.id)
        .maybeSingle();
      isAdmin = profile?.role === "admin";
    }

    const adminSupabase = createSupabaseAdminClient();
    const { data: video, error: videoError } = await adminSupabase
      .from("videos")
      .select("id,storage_path,visibility")
      .eq("id", body.videoId)
      .maybeSingle();

    if (videoError) {
      return jsonNoStore({ error: "Could not verify video access." }, 500);
    }
    if (!video || (video.visibility !== "public" && !isAdmin)) {
      return jsonNoStore({ error: "Video not found or access denied." }, 404);
    }

    if (video.storage_path.startsWith("r2:")) {
      const key = video.storage_path.slice(3);
      if (!key || key.split("/").some((part: string) => !part || part === "." || part === "..")) {
        return jsonNoStore({ error: "The video storage path is invalid." }, 400);
      }
      const { client, bucket } = createR2Client();
      const url = await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 3600 },
      );
      return jsonNoStore({ url });
    }

    const { data: signedData, error: signedError } = await adminSupabase.storage
      .from("videos")
      .createSignedUrl(video.storage_path, 3600);
    if (signedError || !signedData?.signedUrl) {
      return jsonNoStore({ error: "The video could not be loaded." }, 500);
    }
    return jsonNoStore({ url: signedData.signedUrl });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not prepare video playback.";
    return jsonNoStore({ error: message }, 500);
  }
}
