"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Clock, X } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import {
  getCompletionStatusLabel,
  isMissingCompletionStatusColumn,
  normalizeCompletionStatus,
  type FolderCompletionStatus,
} from "@/lib/folder-status";
import { SlidePager } from "@/components/ui/slide-pager";

type Folder = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  thumbnail_path: string | null;
  is_published: boolean;
  completion_status: FolderCompletionStatus;
  created_at: string;
};

type CompletionFilter = "all" | FolderCompletionStatus;

const MAX_COVER_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const FOLDERS_PER_SLIDE = 5;

function safeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
}

function makeSlug(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveCoverUrl(
  thumbnailPath: string | null,
  supabase: ReturnType<typeof createBrowserClient>,
) {
  if (!thumbnailPath) return null;
  if (/^https?:\/\//i.test(thumbnailPath)) return thumbnailPath;
  return supabase?.storage.from("folders").getPublicUrl(thumbnailPath).data.publicUrl ?? null;
}

export function FolderManager() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const formRef = useRef<HTMLFormElement>(null);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null);
  const editNameInputRef = useRef<HTMLInputElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [folders, setFolders] = useState<Folder[]>([]);
  const [page, setPage] = useState(1);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [published, setPublished] = useState(true);
  const [completionStatus, setCompletionStatus] = useState<FolderCompletionStatus>("ongoing");
  const [statusFilter, setStatusFilter] = useState<CompletionFilter>("all");
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [listNotice, setListNotice] = useState("");
  const [listError, setListError] = useState("");

  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPublished, setEditPublished] = useState(true);
  const [editCompletionStatus, setEditCompletionStatus] = useState<FolderCompletionStatus>("ongoing");
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [removeExistingCover, setRemoveExistingCover] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");

  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchFoldersWithFallback = useCallback(async () => {
    if (!supabase) return { data: null, error: null, missingColumn: false };
    const result = await supabase
      .from("folders")
      .select("id,name,slug,description,thumbnail_path,is_published,completion_status,created_at")
      .order("created_at", { ascending: false });
    if (isMissingCompletionStatusColumn(result.error)) {
      const fallback = await supabase
        .from("folders")
        .select("id,name,slug,description,thumbnail_path,is_published,created_at")
        .order("created_at", { ascending: false });
      return {
        data: (fallback.data ?? []).map((row) => ({ ...row, completion_status: "ongoing" as const })) as Folder[],
        error: fallback.error,
        missingColumn: true,
      };
    }
    return {
      data: (result.data ?? []).map((row) => ({
        ...row,
        completion_status: normalizeCompletionStatus(row.completion_status),
      })) as Folder[],
      error: result.error,
      missingColumn: false,
    };
  }, [supabase]);

  const refreshFolders = useCallback(async () => {
    if (!supabase) return;
    const { data, error: queryError, missingColumn } = await fetchFoldersWithFallback();
    if (queryError) setError(queryError.message);
    else {
      setError("");
      setMigrationMissing(missingColumn);
      setFolders(data ?? []);
    }
  }, [fetchFoldersWithFallback, supabase]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase) return;
      const { data, error: queryError, missingColumn } = await fetchFoldersWithFallback();
      if (cancelled) return;
      if (queryError) setError(queryError.message);
      else {
        setError("");
        setMigrationMissing(missingColumn);
        setFolders(data ?? []);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [fetchFoldersWithFallback, supabase]);

  const closeDeleteModal = useCallback(() => {
    if (deleteBusy) return;
    setDeletingFolder(null);
    setDeleteError("");
    lastTriggerRef.current?.focus();
  }, [deleteBusy]);

  const closeEditModal = useCallback(() => {
    if (editBusy) return;
    setEditingFolder(null);
    setEditCoverFile(null);
    setRemoveExistingCover(false);
    setEditError("");
    lastTriggerRef.current?.focus();
  }, [editBusy]);

  useEffect(() => {
    if (!deletingFolder) return;
    cancelDeleteButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeDeleteModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDeleteModal, deletingFolder]);

  useEffect(() => {
    if (!editingFolder) return;
    editNameInputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeEditModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeEditModal, editingFolder]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    if (!supabase) { setError("Supabase is not configured."); return; }
    if (cover && (!IMAGE_TYPES.includes(cover.type) || cover.size > MAX_COVER_SIZE)) {
      setError("Cover image must be JPG, PNG, or WebP and no larger than 5 MB.");
      return;
    }
    const slug = makeSlug(name);
    if (!slug) { setError("Enter a folder name containing letters or numbers."); return; }

    setBusy(true);
    let coverPath: string | null = null;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in as an administrator to create folders.");
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", userData.user.id).single();
      if (profileError) throw profileError;
      if (profile.role !== "admin") throw new Error("Only administrators can create folders.");

      if (cover) {
        coverPath = `${userData.user.id}/${crypto.randomUUID()}-${safeFileName(cover.name)}`;
        const { error: uploadError } = await supabase.storage
          .from("folders")
          .upload(coverPath, cover, { contentType: cover.type, upsert: false });
        if (uploadError) throw uploadError;
      }

      const insertPayload: Record<string, unknown> = {
        name: name.trim(),
        slug,
        description: description.trim() || null,
        thumbnail_path: coverPath,
        is_published: published,
        created_by: userData.user.id,
      };
      if (!migrationMissing) {
        insertPayload.completion_status = completionStatus;
      }
      const { error: insertError } = await supabase.from("folders").insert(insertPayload);
      if (insertError) {
        if (coverPath) {
          const { error: cleanupError } = await supabase.storage.from("folders").remove([coverPath]);
          if (cleanupError) {
            throw new Error(`${insertError.message}; failed to remove uploaded cover: ${cleanupError.message}`);
          }
        }
        throw insertError;
      }

      setName("");
      setDescription("");
      setCover(null);
      setPublished(true);
      setCompletionStatus("ongoing");
      formRef.current?.reset();
      setPage(1);
      setNotice("Folder created successfully.");
      await refreshFolders();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The folder could not be created.");
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(folder: Folder, trigger: HTMLButtonElement) {
    lastTriggerRef.current = trigger;
    setEditingFolder(folder);
    setEditName(folder.name);
    setEditDescription(folder.description ?? "");
    setEditPublished(folder.is_published);
    setEditCompletionStatus(normalizeCompletionStatus(folder.completion_status));
    setEditCoverFile(null);
    setRemoveExistingCover(false);
    setEditError("");
    setListError("");
    setListNotice("");
  }

  async function saveFolderEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingFolder) return;
    setEditError("");
    if (!supabase) { setEditError("Supabase is not configured."); return; }

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError("Nama folder tidak boleh kosong.");
      return;
    }
    if (editCoverFile && (!IMAGE_TYPES.includes(editCoverFile.type) || editCoverFile.size > MAX_COVER_SIZE)) {
      setEditError("Cover image harus JPG, PNG, atau WebP dan maksimal 5 MB.");
      return;
    }

    setEditBusy(true);
    let uploadedCoverPath: string | null = null;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Masuk sebagai administrator untuk mengubah folder.");
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", userData.user.id).single();
      if (profileError) throw profileError;
      if (profile.role !== "admin") throw new Error("Hanya administrator yang dapat mengubah folder.");

      const previousCover = editingFolder.thumbnail_path;
      let nextCoverPath = removeExistingCover ? null : previousCover;

      if (editCoverFile) {
        uploadedCoverPath = `${userData.user.id}/${crypto.randomUUID()}-${safeFileName(editCoverFile.name)}`;
        const { error: uploadError } = await supabase.storage
          .from("folders")
          .upload(uploadedCoverPath, editCoverFile, { contentType: editCoverFile.type, upsert: false });
        if (uploadError) throw uploadError;
        nextCoverPath = uploadedCoverPath;
      }

      const updatePayload: Record<string, unknown> = {
        name: trimmedName,
        description: editDescription.trim() || null,
        thumbnail_path: nextCoverPath,
        is_published: editPublished,
        updated_at: new Date().toISOString(),
      };
      if (!migrationMissing) {
        updatePayload.completion_status = editCompletionStatus;
      }
      const { error: updateError } = await supabase
        .from("folders")
        .update(updatePayload)
        .eq("id", editingFolder.id)
        .select("id")
        .single();

      if (updateError) {
        if (uploadedCoverPath) {
          const { error: cleanupError } = await supabase.storage.from("folders").remove([uploadedCoverPath]);
          if (cleanupError) {
            console.error("[folders/edit] Failed to roll back uploaded cover:", cleanupError.message);
          }
        }
        throw updateError;
      }

      // Clean up replaced/removed cover after successful DB update (best effort).
      if (
        previousCover &&
        previousCover !== nextCoverPath &&
        !previousCover.startsWith("r2:") &&
        !/^https?:\/\//i.test(previousCover)
      ) {
        const { error: removeOldError } = await supabase.storage.from("folders").remove([previousCover]);
        if (removeOldError) {
          console.error("[folders/edit] Failed to remove old folder cover:", removeOldError.message);
        }
      }

      await refreshFolders();
      setEditingFolder(null);
      setEditCoverFile(null);
      setRemoveExistingCover(false);
      setListNotice(`Folder "${trimmedName}" berhasil diperbarui.`);
      lastTriggerRef.current?.focus();
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Folder gagal diperbarui.");
    } finally {
      setEditBusy(false);
    }
  }

  function openDeleteModal(folder: Folder, trigger: HTMLButtonElement) {
    lastTriggerRef.current = trigger;
    setDeletingFolder(folder);
    setDeleteError("");
    setListError("");
    setListNotice("");
  }

  async function confirmDeleteFolder() {
    if (!deletingFolder || deleteBusy) return;
    setDeleteError("");
    setDeleteBusy(true);
    try {
      const response = await fetch("/api/folders/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: deletingFolder.id }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setDeleteError(result.error ?? "Folder gagal dihapus.");
        return;
      }

      const removedName = deletingFolder.name;
      setDeletingFolder(null);
      await refreshFolders();
      setListNotice(`Folder "${removedName}" berhasil dihapus.`);
      lastTriggerRef.current?.focus();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Folder gagal dihapus.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const editingCoverPreview = editingFolder ? resolveCoverUrl(editingFolder.thumbnail_path, supabase) : null;
  const completeCount = folders.filter((folder) => folder.completion_status === "complete").length;
  const ongoingCount = folders.length - completeCount;
  const visibleFolders = folders.filter((folder) => {
    if (statusFilter === "complete") return folder.completion_status === "complete";
    if (statusFilter === "ongoing") return folder.completion_status === "ongoing";
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(visibleFolders.length / FOLDERS_PER_SLIDE));
  const safePage = Math.min(page, totalPages);
  const pagedFolders = visibleFolders.slice(
    (safePage - 1) * FOLDERS_PER_SLIDE,
    safePage * FOLDERS_PER_SLIDE,
  );

  function selectStatusFilter(nextFilter: CompletionFilter) {
    setStatusFilter(nextFilter);
    setSlideDirection("prev");
    setPage(1);
  }

  return (
    <div className="admin-workspace">
      <form ref={formRef} className="setup-card admin-form" onSubmit={submit}>
        <p className="eyebrow">New collection</p>
        <h2>Create a folder</h2>
        {error && <div className="notice" role="alert">{error}</div>}
        {notice && <div className="notice success" role="status">{notice}</div>}
        <div className="field"><label htmlFor="folder-name">Folder name</label><input id="folder-name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></div>
        <div className="field"><label htmlFor="folder-description">Description</label><textarea id="folder-description" rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /></div>
        <div className="field"><label htmlFor="folder-cover">Cover image (optional, max 5 MB)</label><input id="folder-cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setCover(event.target.files?.[0] ?? null)} /></div>
        <div className="field">
          <label>Status video folder</label>
          <div className="admin-status-toggle" role="radiogroup" aria-label="Status video folder">
            <button
              type="button"
              role="radio"
              aria-checked={completionStatus === "ongoing"}
              className={`admin-status-option${completionStatus === "ongoing" ? " is-active is-ongoing" : ""}`}
              onClick={() => setCompletionStatus("ongoing")}
              disabled={migrationMissing}
            >
              <Clock size={14} aria-hidden="true" /> Berjalan
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={completionStatus === "complete"}
              className={`admin-status-option${completionStatus === "complete" ? " is-active is-complete" : ""}`}
              onClick={() => setCompletionStatus("complete")}
              disabled={migrationMissing}
            >
              <CheckCircle2 size={14} aria-hidden="true" /> Lengkap
            </button>
          </div>
        </div>
        <label className="check-field"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Publikasikan folder ini</label>
        <button className="auth-submit" disabled={busy}>{busy ? "Creating folder…" : "Create folder"}</button>
      </form>

      <section className="admin-list">
        <div className="section-heading"><div><p className="eyebrow">Library</p><h2>Folders</h2></div></div>
        {migrationMissing && (
          <div className="notice" role="status">
            Kolom <code>completion_status</code> belum ada di database. Jalankan migrasi <code>supabase/migrations/005_folder_completion_status.sql</code> di Supabase SQL Editor untuk mengaktifkan penyimpanan status Lengkap/Berjalan.
          </div>
        )}
        {folders.length > 0 && (
          <div className="admin-folder-filter-bar">
            <div className="admin-filter-tabs is-completion" role="tablist" aria-label="Filter status kelengkapan folder">
              <button
                type="button"
                role="tab"
                aria-selected={statusFilter === "all"}
                className={`admin-filter-tab${statusFilter === "all" ? " is-active" : ""}`}
                onClick={() => selectStatusFilter("all")}
              >
                <span className="admin-filter-tab-text">Semua</span>
                <span className="admin-filter-tab-count">{folders.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={statusFilter === "complete"}
                className={`admin-filter-tab${statusFilter === "complete" ? " is-active" : ""}`}
                onClick={() => selectStatusFilter("complete")}
              >
                <span className="admin-filter-tab-text">Lengkap</span>
                <span className="admin-filter-tab-count">{completeCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={statusFilter === "ongoing"}
                className={`admin-filter-tab${statusFilter === "ongoing" ? " is-active" : ""}`}
                onClick={() => selectStatusFilter("ongoing")}
              >
                <span className="admin-filter-tab-text">Berjalan</span>
                <span className="admin-filter-tab-count">{ongoingCount}</span>
              </button>
            </div>
          </div>
        )}
        {error && folders.length > 0 && <div className="notice" role="alert">{error}</div>}
        {listError && <div className="notice" role="alert">{listError}</div>}
        {listNotice && <div className="notice success" role="status">{listNotice}</div>}
        <div
          key={`admin-folders-slide-${statusFilter}-${safePage}`}
          className={`slide-stage slide-from-${slideDirection}`}
        >
        {pagedFolders.map((folder) => {
          const thumb = resolveCoverUrl(folder.thumbnail_path, supabase);
          const isComplete = folder.completion_status === "complete";
          return (
            <article className="admin-list-row admin-folder-row" key={folder.id}>
              <div className="admin-folder-info">
                <div className="admin-folder-thumb" aria-hidden="true">
                  {thumb ? <img src={thumb} alt="" /> : <span>V</span>}
                </div>
                <div>
                  <h3>{folder.name}</h3>
                  <p>{folder.slug}{folder.description ? ` · ${folder.description}` : ""}</p>
                </div>
              </div>
              <div className="admin-row-actions">
                <span className={`status-pill admin-inline-pill ${isComplete ? "complete" : "ongoing"}`}>
                  {isComplete ? <CheckCircle2 size={11} aria-hidden="true" /> : <Clock size={11} aria-hidden="true" />}
                  {getCompletionStatusLabel(folder.completion_status)}
                </span>
                <span className={folder.is_published ? "status-pill published" : "status-pill"}>
                  {folder.is_published ? "Dipublikasikan" : "Draf"}
                </span>
                <button
                  type="button"
                  className="video-admin-action"
                  onClick={(event) => openEditModal(folder, event.currentTarget)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="video-admin-action danger"
                  onClick={(event) => openDeleteModal(folder, event.currentTarget)}
                >
                  Delete
                </button>
              </div>
            </article>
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
        {!error && folders.length > 0 && visibleFolders.length === 0 && (
          <div className="empty-state">
            <p>Belum ada folder dengan status {getCompletionStatusLabel(statusFilter as FolderCompletionStatus)}.</p>
          </div>
        )}
        {!error && folders.length === 0 && <div className="empty-state"><p>No folders have been created.</p></div>}
      </section>

      {editingFolder && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditModal();
          }}
        >
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-folder-modal-title"
          >
            <div className="admin-modal-header">
              <div>
                <p className="eyebrow">Edit collection</p>
                <h2 id="edit-folder-modal-title">Edit folder</h2>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={closeEditModal}
                disabled={editBusy}
                aria-label="Tutup modal edit folder"
              >
                <X size={18} />
              </button>
            </div>

            <form className="admin-modal-form" onSubmit={saveFolderEdit}>
              {editError && <div className="notice" role="alert">{editError}</div>}
              <div className="field">
                <label htmlFor="edit-folder-name">Folder name</label>
                <input
                  ref={editNameInputRef}
                  id="edit-folder-name"
                  required
                  maxLength={100}
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-folder-description">Description</label>
                <textarea
                  id="edit-folder-description"
                  rows={3}
                  maxLength={1000}
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-folder-cover">Cover image (optional, max 5 MB)</label>
                {editingCoverPreview && !removeExistingCover && !editCoverFile && (
                  <div className="admin-cover-preview">
                    <img src={editingCoverPreview} alt="" />
                  </div>
                )}
                <input
                  id="edit-folder-cover"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setEditCoverFile(file);
                    if (file) setRemoveExistingCover(false);
                  }}
                />
                {editingFolder.thumbnail_path && !editCoverFile && (
                  <label className="check-field admin-inline-check">
                    <input
                      type="checkbox"
                      checked={removeExistingCover}
                      onChange={(event) => setRemoveExistingCover(event.target.checked)}
                    />
                    Hapus cover image saat ini
                  </label>
                )}
              </div>
              <div className="field">
                <label>Status video folder</label>
                <div className="admin-status-toggle" role="radiogroup" aria-label="Status kelengkapan video folder">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={editCompletionStatus === "ongoing"}
                    className={`admin-status-option${editCompletionStatus === "ongoing" ? " is-active is-ongoing" : ""}`}
                    onClick={() => setEditCompletionStatus("ongoing")}
                    disabled={editBusy || migrationMissing}
                  >
                    <Clock size={14} aria-hidden="true" /> Berjalan
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={editCompletionStatus === "complete"}
                    className={`admin-status-option${editCompletionStatus === "complete" ? " is-active is-complete" : ""}`}
                    onClick={() => setEditCompletionStatus("complete")}
                    disabled={editBusy || migrationMissing}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" /> Lengkap
                  </button>
                </div>
              </div>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={editPublished}
                  onChange={(event) => setEditPublished(event.target.checked)}
                />
                Dipublikasikan (tampil di halaman publik)
              </label>
              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeEditModal}
                  disabled={editBusy}
                >
                  Batal
                </button>
                <button type="submit" className="primary-button" disabled={editBusy}>
                  {editBusy ? "Menyimpan…" : "Simpan perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingFolder && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDeleteModal();
          }}
        >
          <div
            className="admin-modal admin-modal-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-folder-modal-title"
            aria-describedby="delete-folder-modal-description"
          >
            <p className="eyebrow">Konfirmasi</p>
            <h2 id="delete-folder-modal-title">Hapus folder?</h2>
            <p id="delete-folder-modal-description" className="admin-modal-copy">
              Folder <strong>&ldquo;{deletingFolder.name}&rdquo;</strong> akan dihapus permanen.
              Tindakan ini tidak bisa dibatalkan. Video di dalam folder tidak akan dihapus otomatis.
            </p>
            {deleteError && <div className="notice" role="alert">{deleteError}</div>}
            <div className="admin-modal-actions">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                className="secondary-button"
                onClick={closeDeleteModal}
                disabled={deleteBusy}
              >
                Batal
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={() => void confirmDeleteFolder()}
                disabled={deleteBusy}
              >
                {deleteBusy ? "Menghapus…" : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
