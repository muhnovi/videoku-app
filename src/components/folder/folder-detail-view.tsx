"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";
import { FolderVideoFeed, type FolderVideo } from "@/components/folder/folder-video-feed";

type Folder = { id: string; name: string; description: string | null; thumbnail_path: string | null };
type FolderVideoRow = FolderVideo & { created_at: string | null };

function extractPartNumber(title: string): number | null {
  const explicitMatch = title.match(/\b(?:bagian|part|episode|eps|ep|bab|sesi|chapter|ch)\s*[-:.#]?\s*(\d+)\b/i);
  if (explicitMatch) return Number(explicitMatch[1]);
  const hashMatch = title.match(/(?:^|\s)#(\d+)\b/);
  if (hashMatch) return Number(hashMatch[1]);
  const leadingMatch = title.match(/^\s*(\d{1,3})\s*[.):\-–—]\s+/);
  if (leadingMatch) return Number(leadingMatch[1]);
  return null;
}

function sortFolderVideos(videos: FolderVideoRow[]): FolderVideo[] {
  return [...videos].sort((a, b) => {
    const partA = extractPartNumber(a.title);
    const partB = extractPartNumber(b.title);
    if (partA !== null && partB !== null && partA !== partB) {
      return partA - partB;
    }
    if (partA !== null && partB === null) return -1;
    if (partA === null && partB !== null) return 1;
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    if (timeA !== timeB) return timeA - timeB;
    return a.id.localeCompare(b.id);
  });
}

export function FolderDetailView({ folderId }: { folderId: string }) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [videos, setVideos] = useState<FolderVideo[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadFolder() {
      if (!supabase) {
        setError("Supabase is not configured. Complete the setup guide first.");
        setLoading(false);
        return;
      }

      const [folderResult, videosResult] = await Promise.all([
        supabase.from("public_folders").select("id,name,description,thumbnail_path").eq("id", folderId).maybeSingle(),
        supabase.from("public_videos").select("id,title,description,thumbnail_path,duration,category,created_at").eq("folder_id", folderId).order("created_at", { ascending: true }).order("id", { ascending: true }).limit(50),
      ]);

      if (cancelled) return;
      if (folderResult.error || videosResult.error) {
        setError(folderResult.error?.message ?? videosResult.error?.message ?? "The folder could not be loaded.");
      } else {
        setFolder(folderResult.data as Folder | null);
        setVideos(sortFolderVideos((videosResult.data ?? []) as FolderVideoRow[]));
      }
      setLoading(false);
    }

    void loadFolder();
    return () => { cancelled = true; };
  }, [folderId, supabase]);

  if (loading) return <section className="page-shell"><p className="eyebrow">Loading folder</p><div className="folder-grid"><div className="folder-skeleton" /></div></section>;
  if (error) return <section className="page-shell"><p className="eyebrow">Folder</p><h1 className="page-title">Could not load folder</h1><div className="notice" role="alert">{error}</div><Link className="secondary-button" href="/">Back to folders</Link></section>;
  if (!folder) return <section className="page-shell"><p className="eyebrow">Folder</p><h1 className="page-title">Folder not found</h1><p className="page-lead">This folder may have been removed or is not available to your account.</p><Link className="secondary-button" href="/">Back to folders</Link></section>;

  if (videos.length) return <FolderVideoFeed folderId={folder.id} folderName={folder.name} folderDescription={folder.description} videos={videos} />;
  return (
    <section className="page-shell">
      <Link href="/" className="text-link">← All folders</Link>
      <p className="eyebrow" style={{ marginTop: 28 }}>Collection</p>
      <h1 className="page-title">{folder.name}</h1>
      {folder.description && <p className="page-lead">{folder.description}</p>}
      <div className="empty-state"><h3>No videos in this folder</h3><p>Videos assigned to this collection will appear here.</p></div>
    </section>
  );
}
