import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveVideoThumbnailUrl } from "@/lib/thumbnail";

const MAX_RESULTS = 20;
const MAX_CANDIDATES = 100;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;

type SearchRow = {
  id: string;
  folder_id: string | null;
  title: string;
  description: string | null;
  thumbnail_path: string | null;
  duration: number | null;
  visibility: string;
  created_at: string;
};

type FolderRow = {
  id: string;
  name: string;
  is_published: boolean;
};

export type VideoSearchResultItem = {
  id: string;
  title: string;
  folderId: string | null;
  folderName: string;
  duration: number | null;
  thumbnailUrl: string | null;
  visibility: "public" | "private";
  folderIsPublished: boolean;
  href: string;
};

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function computeRelevanceScore(title: string, description: string | null, queryLower: string): number {
  const titleLower = title.toLowerCase();
  if (titleLower === queryLower) return 100;
  if (titleLower.startsWith(queryLower)) return 80;
  const titleIndex = titleLower.indexOf(queryLower);
  if (titleIndex !== -1) {
    return 60 - Math.min(titleIndex, 19);
  }
  const descLower = (description ?? "").toLowerCase();
  const descIndex = descLower.indexOf(queryLower);
  if (descIndex !== -1) {
    return 30 - Math.min(Math.floor(descIndex / 10), 10);
  }
  return 0;
}

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);

  if (query.length < MIN_QUERY_LENGTH) {
    return jsonNoStore({ results: [], total: 0, query, isAdmin: false });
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

    // Load allowed folders strictly via public_folders (anon/user) or folders (admin).
    const folderQuery = isAdmin
      ? supabase.from("folders").select("id,name,is_published")
      : supabase.from("public_folders").select("id,name,is_published");

    const { data: folderData, error: folderError } = await folderQuery;
    if (folderError) {
      return jsonNoStore({ error: "Gagal mencari folder video." }, 500);
    }

    const folderRows = (folderData ?? []) as FolderRow[];
    const folderMap = new Map<string, FolderRow>();
    for (const folder of folderRows) {
      if (!isAdmin && !folder.is_published) continue;
      folderMap.set(folder.id, folder);
    }

    const allowedFolderIds = Array.from(folderMap.keys());
    if (!isAdmin && allowedFolderIds.length === 0) {
      return jsonNoStore({ results: [], total: 0, query, isAdmin: false });
    }

    const likePattern = `%${escapeLikePattern(query)}%`;
    const table = isAdmin ? "videos" : "public_videos";
    const selectCols = "id,folder_id,title,description,thumbnail_path,duration,visibility,created_at";

    let titleQuery = supabase
      .from(table)
      .select(selectCols)
      .ilike("title", likePattern)
      .order("created_at", { ascending: false })
      .limit(MAX_CANDIDATES);

    let descQuery = supabase
      .from(table)
      .select(selectCols)
      .ilike("description", likePattern)
      .order("created_at", { ascending: false })
      .limit(MAX_CANDIDATES);

    if (!isAdmin) {
      titleQuery = titleQuery.in("folder_id", allowedFolderIds);
      descQuery = descQuery.in("folder_id", allowedFolderIds);
    }

    const [titleResult, descResult] = await Promise.all([titleQuery, descQuery]);
    if (titleResult.error || descResult.error) {
      return jsonNoStore({ error: "Gagal mencari video." }, 500);
    }

    const queryLower = query.toLowerCase();
    const deduped = new Map<string, SearchRow>();

    for (const row of [...(titleResult.data ?? []), ...(descResult.data ?? [])] as SearchRow[]) {
      if (!isAdmin) {
        if (row.visibility !== "public") continue;
        if (!row.folder_id || !folderMap.has(row.folder_id)) continue;
      }
      // Verify literal substring match (guards against any escaping edge case).
      const matchesTitle = row.title.toLowerCase().includes(queryLower);
      const matchesDesc = (row.description ?? "").toLowerCase().includes(queryLower);
      if (!matchesTitle && !matchesDesc) continue;
      if (!deduped.has(row.id)) {
        deduped.set(row.id, row);
      }
    }

    const ranked = Array.from(deduped.values()).sort((a, b) => {
      const scoreDiff =
        computeRelevanceScore(b.title, b.description, queryLower) -
        computeRelevanceScore(a.title, a.description, queryLower);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    const total = ranked.length;
    const results: VideoSearchResultItem[] = ranked.slice(0, MAX_RESULTS).map((row) => {
      const folder = row.folder_id ? folderMap.get(row.folder_id) : undefined;
      const thumbnailUrl =
        resolveVideoThumbnailUrl(
          row.id,
          row.thumbnail_path,
          (path) => supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl,
        ) ?? null;

      const href = isAdmin
        ? row.folder_id
          ? `/admin/home/${encodeURIComponent(row.folder_id)}?video=${encodeURIComponent(row.id)}`
          : "/admin/videos"
        : `/folder/${encodeURIComponent(row.folder_id!)}?video=${encodeURIComponent(row.id)}`;

      return {
        id: row.id,
        title: row.title,
        folderId: row.folder_id,
        folderName: folder?.name ?? "Tanpa folder",
        duration: row.duration,
        thumbnailUrl,
        visibility: row.visibility === "public" ? "public" : "private",
        folderIsPublished: folder?.is_published ?? false,
        href,
      };
    });

    return jsonNoStore({ results, total, query, isAdmin });
  } catch {
    return jsonNoStore({ error: "Terjadi kesalahan saat mencari video." }, 500);
  }
}
