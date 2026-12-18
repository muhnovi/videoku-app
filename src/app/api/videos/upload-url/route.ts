import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { createR2Client } from "@/lib/r2/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"]);
const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v)$/i;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Upload details are required." }, { status: 400 });
  }

  const { fileName, contentType, fileSize } = body as {
    fileName?: unknown;
    contentType?: unknown;
    fileSize?: unknown;
  };
  if (
    typeof fileName !== "string" ||
    !fileName.trim() ||
    typeof contentType !== "string" ||
    !VIDEO_TYPES.has(contentType) ||
    typeof fileSize !== "number" ||
    !Number.isSafeInteger(fileSize) ||
    fileSize < 1 ||
    fileSize > MAX_VIDEO_SIZE ||
    !VIDEO_EXTENSIONS.test(fileName)
  ) {
    return NextResponse.json({ error: "Choose an MP4, WebM, MOV, or M4V video no larger than 50 MB." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json({ error: "Sign in as an administrator to upload videos." }, { status: 401 });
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
      return NextResponse.json({ error: "Only administrators can upload videos." }, { status: 403 });
    }

    const { client, bucket } = createR2Client();
    const safeFileName = fileName.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
    const key = `${userData.user.id}/${crypto.randomUUID()}-${safeFileName}`;
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: 600 },
    );
    const deleteUrl = await getSignedUrl(
      client,
      new DeleteObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 600 },
    );

    return NextResponse.json({ uploadUrl, deleteUrl, storagePath: `r2:${key}` });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not prepare the R2 upload.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
