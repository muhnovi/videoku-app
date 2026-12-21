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

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("id-ID")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractPartNumber(title: string): number | null {
  const explicitMatch = title.match(/\b(?:bagian|part|episode|eps|ep|bab|sesi|chapter|ch)\s*[-:.#]?\s*(\d+)\b/i);
  if (explicitMatch) return Number(explicitMatch[1]);
  const hashMatch = title.match(/(?:^|\s)#(\d+)\b/);
  if (hashMatch) return Number(hashMatch[1]);
  const leadingMatch = title.match(/^\s*(\d{1,3})\s*[.):\-–—]\s+/);
  if (leadingMatch) return Number(leadingMatch[1]);
  return null;
}

function extractQueryNumber(queryLower: string): { label: "bagian" | "episode"; number: number } | null {
  const match = queryLower.match(/\b(bagian|episode)\s*(\d+)\b/i);
  if (!match) return null;
  return {
    label: match[1].toLocaleLowerCase("id-ID") === "episode" ? "episode" : "bagian",
    number: Number(match[2]),
  };
}

function matchesSearchQuery(title: string, description: string | null, query: string): boolean {
  const titleLower = normalizeSearchText(title);
  const descLower = normalizeSearchText(description ?? "");
  const queryLower = normalizeSearchText(query);
  const combined = `${titleLower} ${descLower}`;
  const words = queryLower.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;

  for (const word of words) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`(?:^|\\s)${escaped}(?=$|\\s)`, "i").test(combined)) return false;
  }

  const exactNumber = extractQueryNumber(query);
  if (exactNumber) {
    const numberPattern =
      exactNumber.label === "episode"
        ? new RegExp(`\\bepisode\\s*[-:.#]?\\s*${exactNumber.number}\\b`, "i")
        : new RegExp(`\\bbagian\\s*[-:.#]?\\s*${exactNumber.number}\\b`, "i");
    return numberPattern.test(title);
  }

  return true;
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

    const deduped = new Map<string, SearchRow>();

    for (const row of [...(titleResult.data ?? []), ...(descResult.data ?? [])] as SearchRow[]) {
      if (!isAdmin) {
        if (row.visibility !== "public") continue;
        if (!row.folder_id || !folderMap.has(row.folder_id)) continue;
      }
      if (!matchesSearchQuery(row.title, row.description, query)) continue;
      if (!deduped.has(row.id)) {
        deduped.set(row.id, row);
      }
    }

    const ranked = Array.from(deduped.values()).sort((a, b) => {
      const folderA = a.folder_id ? folderMap.get(a.folder_id)?.name ?? "" : "";
      const folderB = b.folder_id ? folderMap.get(b.folder_id)?.name ?? "" : "";
      const folderDiff = folderA.localeCompare(folderB, "id", { numeric: true });
      if (folderDiff !== 0) return folderDiff;
      const partA = extractPartNumber(a.title);
      const partB = extractPartNumber(b.title);
      if (partA !== null && partB !== null && partA !== partB) return partA - partB;
      if (partA !== null && partB === null) return -1;
      if (partA === null && partB !== null) return 1;
      return a.title.localeCompare(b.title, "id", { numeric: true, sensitivity: "base" });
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
