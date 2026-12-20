import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse, type NextRequest } from "next/server";
import { createR2Client, isValidR2Key } from "@/lib/r2/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/thumbnail";

function notFound() {
  return NextResponse.json(
    { error: "Thumbnail not found." },
    { status: 404, headers: { "Cache-Control": "no-store, private" } },
  );
}

export async function GET(request: NextRequest) {
  const videoId = request.nextUrl.searchParams.get("videoId") ?? "";
  if (!UUID_PATTERN.test(videoId)) {
    return NextResponse.json(
      { error: "A valid video ID is required." },
      { status: 400, headers: { "Cache-Control": "no-store, private" } },
    );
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
      .select("id,thumbnail_path,visibility")
      .eq("id", videoId)
      .maybeSingle();

    if (videoError) {
      return NextResponse.json(
        { error: "Could not verify thumbnail access." },
        { status: 500, headers: { "Cache-Control": "no-store, private" } },
      );
    }

    if (!video || !video.thumbnail_path || (video.visibility !== "public" && !isAdmin)) {
      return notFound();
    }

    if (video.thumbnail_path.startsWith("r2:")) {
      const key = video.thumbnail_path.slice(3);
      if (!isValidR2Key(key)) return notFound();
      const { client, bucket } = createR2Client();
      const signedUrl = await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 3600 },
      );
      const cacheControl =
        video.visibility === "public"
          ? "public, max-age=300, stale-while-revalidate=600"
          : "no-store, private";
      return NextResponse.redirect(signedUrl, {
        status: 307,
        headers: { "Cache-Control": cacheControl },
      });
    }

    if (/^https?:\/\//i.test(video.thumbnail_path)) {
      const cacheControl =
        video.visibility === "public"
          ? "public, max-age=300, stale-while-revalidate=600"
          : "no-store, private";
      return NextResponse.redirect(video.thumbnail_path, {
        status: 307,
        headers: { "Cache-Control": cacheControl },
      });
    }

    const { data: publicData } = adminSupabase.storage
      .from("thumbnails")
      .getPublicUrl(video.thumbnail_path);
    if (!publicData.publicUrl) return notFound();

    return NextResponse.redirect(publicData.publicUrl, {
      status: 307,
      headers: {
        "Cache-Control":
          video.visibility === "public"
            ? "public, max-age=300, stale-while-revalidate=600"
            : "no-store, private",
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not load thumbnail.";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store, private" } },
    );
  }
}
