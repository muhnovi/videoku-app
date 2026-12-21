"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Eye, EyeOff, Globe, Lock } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import {
  getCompletionStatusLabel,
  isMissingCompletionStatusColumn,
  normalizeCompletionStatus,
  type FolderCompletionStatus,
} from "@/lib/folder-status";
import { formatExactViewCount, formatViewCount, isMissingViewCountColumn } from "@/lib/view-count";
import { SlidePager } from "@/components/ui/slide-pager";

type AdminFolder = {
  id: string;
  name: string;
  description: string | null;
  thumbnail_path: string | null;
  is_published: boolean;
  completion_status: FolderCompletionStatus;
  created_at: string;
};

type VideoStatRow = {
  folder_id: string | null;
  visibility: string | null;
  view_count?: number | null;
};

type FolderStats = {
  total: number;
  privateCount: number;
  totalViews: number;
};

type FolderFilter = "all" | "published" | "draft";
type CompletionFilter = "all" | FolderCompletionStatus;

const FOLDERS_PER_SLIDE = 3;

export function AdminFolderLibrary() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [folders, setFolders] = useState<AdminFolder[]>([]);
  const [statsByFolder, setStatsByFolder] = useState<Record<string, FolderStats>>({});
  const [filter, setFilter] = useState<FolderFilter>("all");
  const [completionFilter, setCompletionFilter] = useState<CompletionFilter>("all");
  const [page, setPage] = useState(1);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      if (!supabase) {
        setError("Supabase belum dikonfigurasi. Selesaikan panduan penyiapan terlebih dahulu.");
        setLoading(false);
        return;
      }

      const [foldersResult, videosResult] = await Promise.all([
        supabase
          .from("folders")
          .select("id,name,description,thumbnail_path,is_published,completion_status,created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("videos")
          .select("folder_id,visibility,view_count"),
      ]);

      let resolvedVideosResult: { data: VideoStatRow[] | null; error: { message: string } | null } = {
        data: (videosResult.data ?? []) as VideoStatRow[],
        error: videosResult.error,
      };
      if (isMissingViewCountColumn(videosResult.error)) {
        const fallbackVideos = await supabase
          .from("videos")
          .select("folder_id,visibility");
        resolvedVideosResult = {
          data: (fallbackVideos.data ?? []).map((row) => ({ ...row, view_count: 0 })) as VideoStatRow[],
          error: fallbackVideos.error,
        };
      }

      let resolvedFoldersResult: { data: AdminFolder[] | null; error: { message: string } | null } = {
        data: (foldersResult.data ?? []).map((row) => ({
          ...row,
          completion_status: normalizeCompletionStatus(row.completion_status),
        })) as AdminFolder[],
        error: foldersResult.error,
      };
      if (isMissingCompletionStatusColumn(foldersResult.error)) {
        const fallback = await supabase
          .from("folders")
          .select("id,name,description,thumbnail_path,is_published,created_at")
          .order("created_at", { ascending: false });
        resolvedFoldersResult = {
          data: (fallback.data ?? []).map((row) => ({
            ...row,
            completion_status: "ongoing" as const,
          })) as AdminFolder[],
          error: fallback.error,
        };
      }

      if (cancelled) return;
      if (resolvedFoldersResult.error) {
        setError(resolvedFoldersResult.error.message);
      } else {
        setFolders(resolvedFoldersResult.data ?? []);
        if (!resolvedVideosResult.error && resolvedVideosResult.data) {
          const nextStats: Record<string, FolderStats> = {};
          for (const row of resolvedVideosResult.data) {
            if (!row.folder_id) continue;
            const current = nextStats[row.folder_id] ?? { total: 0, privateCount: 0, totalViews: 0 };
            current.total += 1;
            current.totalViews += Number(row.view_count ?? 0);
            if (row.visibility !== "public") {
              current.privateCount += 1;
            }
            nextStats[row.folder_id] = current;
          }
          setStatsByFolder(nextStats);
        }
      }
      setLoading(false);
    }

    void loadFolders();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const publishedCount = folders.filter((folder) => folder.is_published).length;
  const draftCount = folders.length - publishedCount;
  const visibilityFilteredFolders = folders.filter((folder) => {
    if (filter === "published") return folder.is_published;
    if (filter === "draft") return !folder.is_published;
    return true;
  });
  const completeCount = visibilityFilteredFolders.filter((folder) => folder.completion_status === "complete").length;
  const ongoingCount = visibilityFilteredFolders.length - completeCount;
  const totalPrivateVideos = Object.values(statsByFolder).reduce(
    (sum, item) => sum + item.privateCount,
    0,
  );

  const visibleFolders = visibilityFilteredFolders.filter((folder) => {
    if (completionFilter === "complete") return folder.completion_status === "complete";
    if (completionFilter === "ongoing") return folder.completion_status === "ongoing";
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(visibleFolders.length / FOLDERS_PER_SLIDE));
  const safePage = Math.min(page, totalPages);
  const pagedFolders = visibleFolders.slice(
    (safePage - 1) * FOLDERS_PER_SLIDE,
    safePage * FOLDERS_PER_SLIDE,
  );

  function selectFilter(nextFilter: FolderFilter) {
    setFilter(nextFilter);
    setSlideDirection("prev");
    setPage(1);
  }

  function selectCompletionFilter(nextFilter: CompletionFilter) {
    setCompletionFilter(nextFilter);
    setSlideDirection("prev");
    setPage(1);
  }

  if (loading) {
    return (
      <div className="folder-grid" aria-label="Memuat semua folder">
        {[1, 2, 3].map((item) => (
          <div className="folder-skeleton" key={item} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="notice" role="alert">
        <strong>Gagal memuat folder admin.</strong>
        <p>{error}</p>
      </div>
    );
  }

  if (!folders.length) {
    return (
      <div className="empty-state">
        <h3>Belum ada folder</h3>
        <p>Buat folder baru (published atau draft) dari menu Kelola Folder.</p>
        <Link className="secondary-button" href="/admin/folders" style={{ marginTop: 12 }}>
          Kelola folder
        </Link>
      </div>
    );
  }

  return (
    <div className="admin-home-content">
      <div className="admin-home-toolbar">
        <div className="admin-filter-groups">
          <div className="admin-filter-group">
            <span className="admin-filter-label" id="admin-filter-publication-label">
              Status publikasi
            </span>
            <div
              className="admin-filter-tabs is-publication"
              role="tablist"
              aria-labelledby="admin-filter-publication-label"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filter === "all"}
                className={`admin-filter-tab${filter === "all" ? " is-active" : ""}`}
                onClick={() => selectFilter("all")}
              >
                <span className="admin-filter-tab-text">Semua</span>
                <span className="admin-filter-tab-count">{folders.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "published"}
                className={`admin-filter-tab${filter === "published" ? " is-active" : ""}`}
                onClick={() => selectFilter("published")}
              >
                <span className="admin-filter-tab-text">Dipublikasikan</span>
                <span className="admin-filter-tab-count">{publishedCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "draft"}
                className={`admin-filter-tab${filter === "draft" ? " is-active" : ""}`}
                onClick={() => selectFilter("draft")}
              >
                <span className="admin-filter-tab-text">Draf</span>
                <span className="admin-filter-tab-count">{draftCount}</span>
              </button>
            </div>
          </div>

          <div className="admin-filter-group">
            <span className="admin-filter-label" id="admin-filter-completion-label">
              Kelengkapan seri
            </span>
            <div
              className="admin-filter-tabs is-completion"
              role="tablist"
              aria-labelledby="admin-filter-completion-label"
            >
              <button
                type="button"
                role="tab"
                aria-selected={completionFilter === "all"}
                className={`admin-filter-tab${completionFilter === "all" ? " is-active" : ""}`}
                onClick={() => selectCompletionFilter("all")}
              >
                <span className="admin-filter-tab-text">Semua</span>
                <span className="admin-filter-tab-count">{visibilityFilteredFolders.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={completionFilter === "complete"}
                className={`admin-filter-tab${completionFilter === "complete" ? " is-active" : ""}`}
                onClick={() => selectCompletionFilter("complete")}
              >
                <span className="admin-filter-tab-text">Lengkap</span>
                <span className="admin-filter-tab-count">{completeCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={completionFilter === "ongoing"}
                className={`admin-filter-tab${completionFilter === "ongoing" ? " is-active" : ""}`}
                onClick={() => selectCompletionFilter("ongoing")}
              >
                <span className="admin-filter-tab-text">Berjalan</span>
                <span className="admin-filter-tab-count">{ongoingCount}</span>
              </button>
            </div>
          </div>
        </div>

        {totalPrivateVideos > 0 && (
          <span className="admin-private-summary">
            <Lock size={13} aria-hidden="true" />
            {totalPrivateVideos} video private hanya terlihat oleh admin
          </span>
        )}
      </div>

      {!visibleFolders.length ? (
        <div className="empty-state">
          <h3>Tidak ada folder di kategori ini</h3>
          <p>
            {completionFilter !== "all"
              ? `Tidak ada folder berstatus ${getCompletionStatusLabel(completionFilter)} pada filter ini.`
              : filter === "draft"
                ? "Semua folder saat ini berstatus dipublikasikan."
                : "Belum ada folder yang dipublikasikan."}
          </p>
        </div>
      ) : (
        <>
          <div
            key={`admin-home-folders-slide-${filter}-${completionFilter}-${safePage}`}
            className={`folder-grid slide-stage slide-from-${slideDirection}`}
          >
            {pagedFolders.map((folder) => {
              const cover = folder.thumbnail_path
                ? /^https?:\/\//i.test(folder.thumbnail_path)
                  ? folder.thumbnail_path
                  : supabase?.storage.from("folders").getPublicUrl(folder.thumbnail_path).data.publicUrl
                : null;
              const stats = statsByFolder[folder.id] ?? { total: 0, privateCount: 0, totalViews: 0 };
              const isComplete = folder.completion_status === "complete";

              return (
                <Link
                  href={`/admin/home/${folder.id}`}
                  className={`folder-card${folder.is_published ? "" : " is-draft"}`}
                  key={folder.id}
                >
                  <div className="folder-cover">
                    {cover ? <img src={cover} alt="" /> : <span aria-hidden="true">V</span>}
                  </div>
                  <div className="folder-card-copy">
                    <div className="folder-card-badges">
                      <span
                        className={`status-pill admin-inline-pill ${isComplete ? "complete" : "ongoing"}`}
                      >
                        {isComplete ? (
                          <CheckCircle2 size={11} aria-hidden="true" />
                        ) : (
                          <Clock size={11} aria-hidden="true" />
                        )}
                        {getCompletionStatusLabel(folder.completion_status)}
                      </span>
                      <span
                        className={
                          folder.is_published
                            ? "status-pill published admin-inline-pill"
                            : "status-pill draft admin-inline-pill"
                        }
                      >
                        {folder.is_published ? (
                          <Globe size={11} aria-hidden="true" />
                        ) : (
                          <EyeOff size={11} aria-hidden="true" />
                        )}
                        {folder.is_published ? "Dipublikasikan" : "Draf"}
                      </span>
                      <span className="folder-video-count">
                        {stats.total} video
                      </span>
                      <span
                        className="folder-view-badge"
                        title={formatExactViewCount(stats.totalViews)}
                        aria-label={formatExactViewCount(stats.totalViews)}
                      >
                        <Eye size={12} aria-hidden="true" />
                        {formatViewCount(stats.totalViews)}
                      </span>
                      {stats.privateCount > 0 && (
                        <span className="status-pill private admin-inline-pill">
                          <Lock size={11} aria-hidden="true" />
                          {stats.privateCount} private
                        </span>
                      )}
                    </div>
                    <h2>{folder.name}</h2>
                    <p>
                      {folder.description ||
                        (folder.is_published
                          ? "A curated collection of videos."
                          : "Folder draft — hanya terlihat oleh admin.")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
          <SlidePager
            currentPage={safePage}
            totalItems={visibleFolders.length}
            pageSize={FOLDERS_PER_SLIDE}
            itemLabel="folder"
            onPageChange={(nextPage, direction) => {
              setSlideDirection(direction);
              setPage(nextPage);
            }}
          />
        </>
      )}
    </div>
  );
}
