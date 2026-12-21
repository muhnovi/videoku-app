import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { UUID_PATTERN } from "@/lib/thumbnail";
import { isMissingIncrementViewRpc, isMissingViewCountColumn } from "@/lib/view-count";

const COOLDOWN_MS = 30_000;
const MAX_CACHE_ENTRIES = 2_000;
const recentViews = new Map<string, number>();

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

function getClientKey(request: NextRequest, videoId: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown";
  return `${ip}:${videoId}`;
}

function pruneCooldownMap(now: number) {
  if (recentViews.size < MAX_CACHE_ENTRIES) return;
  for (const [key, expiresAt] of recentViews.entries()) {
    if (expiresAt <= now) recentViews.delete(key);
  }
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
    !UUID_PATTERN.test(body.videoId)
  ) {
    return jsonNoStore({ error: "ID video tidak valid." }, 400);
  }

  const videoId = body.videoId;
  const now = Date.now();
  const clientKey = getClientKey(request, videoId);
  const cooldownUntil = recentViews.get(clientKey) ?? 0;

  if (cooldownUntil > now) {
    return jsonNoStore({ tracked: false, reason: "cooldown" });
  }

  try {
    const adminSupabase = createSupabaseAdminClient();
    const { data, error } = await adminSupabase.rpc("increment_video_view", {
      p_video_id: videoId,
    });

    if (error) {
      if (isMissingIncrementViewRpc(error) || isMissingViewCountColumn(error)) {
        return jsonNoStore({ tracked: false, reason: "migration_pending" });
      }
      return jsonNoStore({ error: "Gagal mencatat tayangan video." }, 500);
    }

    if (data === null || data === undefined) {
      return jsonNoStore({ error: "Video tidak ditemukan." }, 404);
    }

    pruneCooldownMap(now);
    recentViews.set(clientKey, now + COOLDOWN_MS);

    return jsonNoStore({ tracked: true, viewCount: Number(data) });
  } catch {
    return jsonNoStore({ error: "Gagal mencatat tayangan video." }, 500);
  }
}
