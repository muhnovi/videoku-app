"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Eye } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import {
  getCompletionStatusLabel,
  isMissingCompletionStatusColumn,
  normalizeCompletionStatus,
  type FolderCompletionStatus,
} from "@/lib/folder-status";
import { formatExactViewCount, formatViewCount, isMissingViewCountColumn } from "@/lib/view-count";
import { SlidePager } from "@/components/ui/slide-pager";

type Folder = {
  id: string;
  name: string;
  description: string | null;
  thumbnail_path: string | null;
  completion_status: FolderCompletionStatus;
  view_count: number;
};

const FOLDERS_PER_SLIDE = 3;

export function FolderLibrary() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [page, setPage] = useState(1);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [skeletonCount, setSkeletonCount] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem("videoku_public_folder_count") ?? "2");
      return Number.isFinite(saved) && saved > 0 ? Math.min(saved, 3) : 2;
    } catch {
      return 2;
    }
  });

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      if (!supabase) {
        setError("Supabase is not configured. Complete the setup guide first.");
        setLoading(false);
        return;
      }

      const result = await supabase
        .from("public_folders")
        .select("id,name,description,thumbnail_path,completion_status,view_count")
        .order("created_at", { ascending: false });

      if (isMissingViewCountColumn(result.error)) {
        const noViewResult = await supabase
          .from("public_folders")
          .select("id,name,description,thumbnail_path,completion_status")
          .order("created_at", { ascending: false });

        if (isMissingCompletionStatusColumn(noViewResult.error)) {
          const fallback = await supabase
            .from("public_folders")
            .select("id,name,description,thumbnail_path")
            .order("created_at", { ascending: false });
          if (cancelled) return;
          if (fallback.error) setError(fallback.error.message);
          else {
            setFolders(
              (fallback.data ?? []).map((row) => ({
                ...row,
                completion_status: "ongoing" as const,
                view_count: 0,
              })) as Folder[],
            );
          }
          setLoading(false);
          return;
        }

        if (cancelled) return;
        if (noViewResult.error) setError(noViewResult.error.message);
        else {
          setFolders(
            (noViewResult.data ?? []).map((row) => ({
              ...row,
              completion_status: normalizeCompletionStatus(row.completion_status),
              view_count: 0,
            })) as Folder[],
          );
        }
        setLoading(false);
        return;
      }

      if (isMissingCompletionStatusColumn(result.error)) {
        const fallback = await supabase
          .from("public_folders")
          .select("id,name,description,thumbnail_path")
          .order("created_at", { ascending: false });
        if (cancelled) return;
        if (fallback.error) setError(fallback.error.message);
        else {
          setFolders(
            (fallback.data ?? []).map((row) => ({
              ...row,
              completion_status: "ongoing" as const,
              view_count: 0,
            })) as Folder[],
          );
        }
        setLoading(false);
        return;
      }

      if (cancelled) return;
      if (result.error) setError(result.error.message);
      else {
        const loaded = (result.data ?? []).map((row) => ({
          ...row,
          completion_status: normalizeCompletionStatus(row.completion_status),
          view_count: Number(row.view_count ?? 0),
        })) as Folder[];
        setFolders(loaded);
        setSkeletonCount(loaded.length);
        try {
          window.localStorage.setItem("videoku_public_folder_count", String(Math.min(loaded.length, 3)));
        } catch {}
      }
      setLoading(false);
    }

    void loadFolders();
    return () => { cancelled = true; };
  }, [supabase]);

  if (loading) {
    return (
      <div className="folder-grid" aria-label="Memuat folder" aria-busy="true">
        {Array.from({ length: skeletonCount }, (_, index) => (
          <div className="folder-skeleton" key={index} />
        ))}
      </div>
    );
  }

  if (error) {
    return <div className="notice" role="alert"><strong>Folder tidak dapat dimuat.</strong><p>{error}</p></div>;
  }

  if (!folders.length) {
    return <div className="empty-state"><h3>Belum ada folder</h3><p>Folder yang dipublikasikan akan muncul di sini.</p></div>;
  }

  const totalPages = Math.max(1, Math.ceil(folders.length / FOLDERS_PER_SLIDE));
  const safePage = Math.min(page, totalPages);
  const pagedFolders = folders.slice(
    (safePage - 1) * FOLDERS_PER_SLIDE,
    safePage * FOLDERS_PER_SLIDE,
  );

  return (
    <div className="folder-library-shell">
      <div
        key={`public-folders-slide-${safePage}`}
        className={`folder-grid slide-stage slide-from-${slideDirection}`}
      >
        {pagedFolders.map((folder) => {
          const cover = folder.thumbnail_path
            ? /^https?:\/\//i.test(folder.thumbnail_path)
              ? folder.thumbnail_path
              : supabase?.storage.from("folders").getPublicUrl(folder.thumbnail_path).data.publicUrl
            : null;

          const isComplete = folder.completion_status === "complete";
          return (
            <Link href={`/folder/${folder.id}`} className="folder-card" key={folder.id}>
              <div className="folder-cover">
                {cover ? <img src={cover} alt="" /> : <span aria-hidden="true">V</span>}
              </div>
              <div className="folder-card-copy">
                <div className="folder-card-badges">
                  <span className={`status-pill admin-inline-pill ${isComplete ? "complete" : "ongoing"}`}>
                    {isComplete ? (
                      <CheckCircle2 size={11} aria-hidden="true" />
                    ) : (
                      <Clock size={11} aria-hidden="true" />
                    )}
                    {getCompletionStatusLabel(folder.completion_status)}
                  </span>
                  <span
                    className="folder-view-badge"
                    title={formatExactViewCount(folder.view_count)}
                    aria-label={formatExactViewCount(folder.view_count)}
                  >
                    <Eye size={12} aria-hidden="true" />
                    {formatViewCount(folder.view_count)}
                  </span>
                </div>
                <h2>{folder.name}</h2>
                <p>{folder.description || "A curated collection of videos."}</p>
              </div>
            </Link>
          );
        })}
      </div>
      <SlidePager
        currentPage={safePage}
        totalItems={folders.length}
        pageSize={FOLDERS_PER_SLIDE}
        itemLabel="folder"
        onPageChange={(nextPage, direction) => {
          setSlideDirection(direction);
          setPage(nextPage);
        }}
      />
    </div>
  );
}
