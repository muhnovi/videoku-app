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

  if (typeof body !== "object" || body === null || !("storagePath" in body) || typeof body.storagePath !== "string") {
    return NextResponse.json({ error: "A video storage path is required." }, { status: 400 });
  }

  const key = body.storagePath.startsWith("r2:") ? body.storagePath.slice(3) : "";
  if (!key || key.split("/").some((part: string) => !part || part === "." || part === "..")) {
    return NextResponse.json({ error: "The video storage path is invalid." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json({ error: "Sign in as an administrator to clean up uploads." }, { status: 401 });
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
      return NextResponse.json({ error: "Only administrators can clean up uploads." }, { status: 403 });
    }
    if (!key.startsWith(`${userData.user.id}/`)) {
      return NextResponse.json({ error: "The upload does not belong to this administrator." }, { status: 403 });
    }

    const { client, bucket } = createR2Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return NextResponse.json({ success: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not remove the incomplete R2 upload.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
