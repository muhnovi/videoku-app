"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";
import { sortFolderVideos } from "@/lib/folder-sort";
import { isMissingViewCountColumn } from "@/lib/view-count";
import { FolderVideoFeed, type FolderVideo } from "@/components/folder/folder-video-feed";

type Folder = { id: string; name: string; description: string | null; thumbnail_path: string | null };
type FolderVideoRow = FolderVideo & { created_at: string | null };

export function FolderDetailView({
  folderId,
  initialVideoId = null,
}: {
  folderId: string;
  initialVideoId?: string | null;
}) {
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

      const [folderResult, initialVideosResult] = await Promise.all([
        supabase.from("public_folders").select("id,name,description,thumbnail_path").eq("id", folderId).maybeSingle(),
        supabase.from("public_videos").select("id,title,description,thumbnail_path,duration,category,view_count,created_at").eq("folder_id", folderId).order("created_at", { ascending: true }).order("id", { ascending: true }).limit(50),
      ]);

      let videosResult: { data: FolderVideoRow[] | null; error: { message: string } | null } = {
        data: (initialVideosResult.data ?? []) as FolderVideoRow[],
        error: initialVideosResult.error,
      };
      if (isMissingViewCountColumn(initialVideosResult.error)) {
        const fallback = await supabase
          .from("public_videos")
          .select("id,title,description,thumbnail_path,duration,category,created_at")
          .eq("folder_id", folderId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .limit(50);
        videosResult = {
          data: (fallback.data ?? []).map((row) => ({ ...row, view_count: 0 })) as FolderVideoRow[],
          error: fallback.error,
        };
      }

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

  if (loading) return <section className="page-shell"><p className="eyebrow">Memuat folder</p><div className="folder-grid"><div className="folder-skeleton" /></div></section>;
  if (error) return <section className="page-shell"><p className="eyebrow">Folder</p><h1 className="page-title">Folder tidak dapat dimuat</h1><div className="notice" role="alert">{error}</div><Link className="secondary-button" href="/">Kembali ke folder</Link></section>;
  if (!folder) return <section className="page-shell"><p className="eyebrow">Folder</p><h1 className="page-title">Folder tidak ditemukan</h1><p className="page-lead">Folder ini mungkin telah dihapus atau tidak tersedia untuk akun Anda.</p><Link className="secondary-button" href="/">Kembali ke folder</Link></section>;

  if (videos.length) {
    return (
      <FolderVideoFeed
        folderId={folder.id}
        folderName={folder.name}
        folderDescription={folder.description}
        videos={videos}
        initialVideoId={initialVideoId}
      />
    );
  }
  return (
    <section className="page-shell">
      <Link href="/" className="text-link">← Semua folder</Link>
      <p className="eyebrow" style={{ marginTop: 28 }}>Collection</p>
      <h1 className="page-title">{folder.name}</h1>
      {folder.description && <p className="page-lead">{folder.description}</p>}
      <div className="empty-state"><h3>Belum ada video di folder ini</h3><p>Video yang ditambahkan ke koleksi ini akan muncul di sini.</p></div>
    </section>
  );
}
