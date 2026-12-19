import { DeleteObjectCommand } from "@aws-sdk/client-s3";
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

  if (typeof body !== "object" || body === null || !("videoId" in body) || typeof body.videoId !== "string") {
    return NextResponse.json({ error: "A video ID is required." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json({ error: "Sign in as an administrator to delete videos." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .single();
    if (profileError) {
      return NextResponse.json({ error: "Could not verify administrator access." }, { status: 500 });
    }
    if (profile.role !== "admin") {
      return NextResponse.json({ error: "Only administrators can delete videos." }, { status: 403 });
    }

    const { data: video, error: videoError } = await supabase
      .from("videos")
      .select("id,storage_path,thumbnail_path")
      .eq("id", body.videoId)
      .maybeSingle();
    if (videoError) {
      return NextResponse.json({ error: "Could not load the video for deletion." }, { status: 500 });
    }
    if (!video) {
      return NextResponse.json({ error: "Video not found." }, { status: 404 });
    }

    if (video.storage_path.startsWith("r2:")) {
      const key = video.storage_path.slice(3);
      if (!key || key.split("/").some((part: string) => !part || part === "." || part === "..")) {
        return NextResponse.json({ error: "The video storage path is invalid." }, { status: 400 });
      }
      const { client, bucket } = createR2Client();
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } else {
      const { error: storageError } = await supabase.storage.from("videos").remove([video.storage_path]);
      if (storageError) {
        return NextResponse.json({ error: `Could not delete the video file: ${storageError.message}` }, { status: 500 });
      }
    }

    if (video.thumbnail_path) {
      const { error: thumbnailError } = await supabase.storage.from("thumbnails").remove([video.thumbnail_path]);
      if (thumbnailError) {
        return NextResponse.json({ error: `Could not delete the video thumbnail: ${thumbnailError.message}` }, { status: 500 });
      }
    }

    const { error: deleteError } = await supabase.from("videos").delete().eq("id", video.id);
    if (deleteError) {
      return NextResponse.json({ error: `Could not delete the video record: ${deleteError.message}` }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "The video could not be deleted.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
