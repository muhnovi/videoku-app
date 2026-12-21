import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/thumbnail";
import { isMissingRecordViewRpc, isMissingViewCountColumn } from "@/lib/view-count";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const MAX_CACHE_ENTRIES = 10_000;
const recentRequests = new Map<string, number[]>();
const VIEWER_KEY_PATTERN = /^[0-9a-f]{64}$/;

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwarded || realIp || "unknown";
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function consumeRateLimit(ip: string, now: number): boolean {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, timestamps] of recentRequests.entries()) {
    const fresh = timestamps.filter((timestamp) => timestamp > cutoff);
    if (fresh.length === 0) recentRequests.delete(key);
    else recentRequests.set(key, fresh);
  }

  if (recentRequests.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = recentRequests.keys().next().value as string | undefined;
    if (oldestKey) recentRequests.delete(oldestKey);
  }

  const timestamps = recentRequests.get(ip) ?? [];
  if (timestamps.length >= RATE_LIMIT_MAX) {
    recentRequests.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  recentRequests.set(ip, timestamps);
  return true;
}

export async function POST(request: NextRequest) {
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
    !UUID_PATTERN.test(body.videoId) ||
    !("viewerKey" in body) ||
    typeof body.viewerKey !== "string" ||
    !VIEWER_KEY_PATTERN.test(body.viewerKey)
  ) {
    return jsonNoStore({ error: "ID video atau identitas penonton tidak valid." }, 400);
  }

  const now = Date.now();
  const ip = getClientIp(request);
  if (!consumeRateLimit(ip, now)) {
    return jsonNoStore({ tracked: false, reason: "rate_limited" }, 429);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    let userId: string | null = null;
    let isAdmin = false;
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      isAdmin = profile?.role === "admin";
      userId = user.id;
    }

    const adminSupabase = createSupabaseAdminClient();
    const { data: video, error: videoError } = await adminSupabase
      .from("videos")
      .select("id,user_id,visibility,folder_id")
      .eq("id", body.videoId)
      .maybeSingle();

    if (videoError) {
      return jsonNoStore({ error: "Gagal memverifikasi video." }, 500);
    }
    if (!video || video.visibility !== "public") {
      return jsonNoStore({ tracked: false, reason: "video_not_public" });
    }

    if (isAdmin || (userId && video.user_id === userId)) {
      return jsonNoStore({ tracked: false, reason: "owner" });
    }

    if (video.folder_id) {
      const { data: folder } = await adminSupabase
        .from("folders")
        .select("is_published")
        .eq("id", video.folder_id)
        .maybeSingle();
      if (!folder?.is_published) {
        return jsonNoStore({ tracked: false, reason: "video_not_public" });
      }
    } else {
      return jsonNoStore({ tracked: false, reason: "video_not_public" });
    }

    const ipHash = await sha256(ip);
    const { data, error } = await adminSupabase.rpc("record_video_view", {
      p_video_id: body.videoId,
      p_viewer_key: body.viewerKey,
      p_user_id: userId,
      p_ip_hash: ipHash,
    });

    if (error) {
      if (isMissingRecordViewRpc(error) || isMissingViewCountColumn(error)) {
        return jsonNoStore({ tracked: false, reason: "migration_pending" });
      }
      return jsonNoStore({ error: "Gagal mencatat tayangan video." }, 500);
    }

    if (data === null || data === undefined) {
      return jsonNoStore({ tracked: false, reason: "video_not_public" });
    }

    return jsonNoStore({ tracked: true, viewCount: Number(data) });
  } catch {
    return jsonNoStore({ error: "Gagal mencatat tayangan video." }, 500);
  }
}
