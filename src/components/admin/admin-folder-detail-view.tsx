"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, EyeOff } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { sortFolderVideos } from "@/lib/folder-sort";
import { isMissingViewCountColumn } from "@/lib/view-count";
import { FolderVideoFeed, type FolderVideo } from "@/components/folder/folder-video-feed";

type AdminFolder = {
  id: string;
  name: string;
  description: string | null;
  thumbnail_path: string | null;
  is_published: boolean;
};

type AdminVideoRow = FolderVideo & {
  created_at: string | null;
  visibility: string | null;
};

export function AdminFolderDetailView({
  folderId,
  initialVideoId = null,
}: {
  folderId: string;
  initialVideoId?: string | null;
}) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [folder, setFolder] = useState<AdminFolder | null>(null);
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
        supabase
          .from("folders")
          .select("id,name,description,thumbnail_path,is_published")
          .eq("id", folderId)
          .maybeSingle(),
        supabase
          .from("videos")
          .select("id,title,description,thumbnail_path,duration,category,visibility,view_count,created_at")
          .eq("folder_id", folderId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true }),
      ]);

      let videosResult: { data: AdminVideoRow[] | null; error: { message: string } | null } = {
        data: (initialVideosResult.data ?? []) as AdminVideoRow[],
        error: initialVideosResult.error,
      };
      if (isMissingViewCountColumn(initialVideosResult.error)) {
        const fallback = await supabase
          .from("videos")
          .select("id,title,description,thumbnail_path,duration,category,visibility,created_at")
          .eq("folder_id", folderId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true });
        videosResult = {
          data: (fallback.data ?? []).map((row) => ({ ...row, view_count: 0 })) as AdminVideoRow[],
          error: fallback.error,
        };
      }

      if (cancelled) return;
      if (folderResult.error || videosResult.error) {
        setError(
          folderResult.error?.message ??
            videosResult.error?.message ??
            "Folder tidak dapat dimuat.",
        );
      } else {
        setFolder(folderResult.data as AdminFolder | null);
        setVideos(sortFolderVideos((videosResult.data ?? []) as AdminVideoRow[]));
      }
      setLoading(false);
    }

    void loadFolder();
    return () => {
      cancelled = true;
    };
  }, [folderId, supabase]);

  if (loading) {
    return (
      <section className="page-shell">
        <p className="eyebrow">Memuat folder admin</p>
        <div className="folder-grid">
          <div className="folder-skeleton" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-shell">
        <p className="eyebrow">Admin Home</p>
        <h1 className="page-title">Gagal memuat folder</h1>
        <div className="notice" role="alert">
          {error}
        </div>
        <Link className="secondary-button" href="/admin/home">
          Kembali ke Admin Home
        </Link>
      </section>
    );
  }

  if (!folder) {
    return (
      <section className="page-shell">
        <p className="eyebrow">Admin Home</p>
        <h1 className="page-title">Folder tidak ditemukan</h1>
        <p className="page-lead">Folder ini mungkin sudah dihapus.</p>
        <Link className="secondary-button" href="/admin/home">
          Kembali ke Admin Home
        </Link>
      </section>
    );
  }

  if (videos.length) {
    return (
      <FolderVideoFeed
        folderId={folder.id}
        folderName={folder.name}
        folderDescription={folder.description}
        videos={videos}
        backHref="/admin/home"
        backLabel="Semua folder (Admin)"
        routePath={`/admin/home/${folder.id}`}
        folderIsPublished={folder.is_published}
        showVisibilityBadges
        initialVideoId={initialVideoId}
      />
    );
  }

  return (
    <section className="page-shell">
      <Link href="/admin/home" className="text-link">
        <ArrowLeft size={15} aria-hidden="true" /> Kembali ke Admin Home
      </Link>
      <div className="admin-empty-folder-heading">
        <p className="eyebrow" style={{ marginTop: 28, marginBottom: 0 }}>
          Mode Admin · Collection
        </p>
        {!folder.is_published && (
          <span className="status-pill draft admin-inline-pill" style={{ marginTop: 24 }}>
            <EyeOff size={11} aria-hidden="true" />
            Draf
          </span>
        )}
      </div>
      <h1 className="page-title">{folder.name}</h1>
      {folder.description && <p className="page-lead">{folder.description}</p>}
      <div className="empty-state">
        <h3>Belum ada video di folder ini</h3>
        <p>Tambahkan video (public atau private) melalui menu Kelola Video.</p>
        <Link className="secondary-button" href="/admin/videos" style={{ marginTop: 12 }}>
          Kelola video
        </Link>
      </div>
    </section>
  );
}
