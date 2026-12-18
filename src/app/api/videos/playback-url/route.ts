import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { createR2Client } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("storagePath" in body) || typeof body.storagePath !== "string" || !body.storagePath.startsWith("r2:")) {
    return NextResponse.json({ error: "A valid R2 storage path is required." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: video, error: videoError } = await supabase
      .from("videos")
      .select("storage_path")
      .eq("storage_path", body.storagePath)
      .maybeSingle();

    if (videoError) {
      return NextResponse.json({ error: "Could not verify video access." }, { status: 500 });
    }
    if (!video) {
      return NextResponse.json({ error: "Video not found or access denied." }, { status: 404 });
    }
    const key = video.storage_path.slice(3);
    if (!key || key.includes("..")) {
      return NextResponse.json({ error: "The video storage path is invalid." }, { status: 400 });
    }

    const { client, bucket } = createR2Client();
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 3600 },
    );
    return NextResponse.json({ url });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not prepare video playback.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
