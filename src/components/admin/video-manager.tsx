"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { SlidePager } from "@/components/ui/slide-pager";
import {
  MAX_THUMBNAIL_SIZE,
  resolveVideoThumbnailUrl,
  THUMBNAIL_IMAGE_TYPES,
  validateThumbnailFile,
} from "@/lib/thumbnail";

type Folder = { id: string; name: string };
type Video = { id: string; title: string; description: string | null; category: string | null; folder_id: string | null; visibility: string; thumbnail_path: string | null; created_at: string };
type PickerOption = { value: string; label: string; description?: string };
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const VIDEOS_PER_SLIDE = 10;
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];
const IMAGE_TYPES: readonly string[] = THUMBNAIL_IMAGE_TYPES;

function safeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
}

function getVideoContentType(file: File) {
  if (VIDEO_TYPES.includes(file.type)) return file.type;
  if (/\.webm$/i.test(file.name)) return "video/webm";
  if (/\.mov$/i.test(file.name)) return "video/quicktime";
  if (/\.m4v$/i.test(file.name)) return "video/x-m4v";
  return "video/mp4";
}

function readDuration(file: File) {
  return new Promise<number | null>((resolve) => {
    const source = URL.createObjectURL(file);
    const media = document.createElement("video");
    media.preload = "metadata";
    media.onloadedmetadata = () => {
      URL.revokeObjectURL(source);
      resolve(Number.isFinite(media.duration) ? Math.round(media.duration) : null);
    };
    media.onerror = () => {
      URL.revokeObjectURL(source);
      resolve(null);
    };
    media.src = source;
  });
}

function StyledDropdown({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: PickerOption[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const pickerRef = useRef<HTMLDetailsElement>(null);
  const selected = options.find((option) => option.value === value);

  return (
    <details className="styled-picker" ref={pickerRef}>
      <summary className="styled-picker-trigger" aria-label={`${label}: ${selected?.label ?? placeholder}`}>
        <span>{selected?.label ?? placeholder}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <div className="styled-picker-menu" role="group" aria-label={`${label} options`}>
        {options.map((option) => (
          <button
            type="button"
            className="styled-picker-option"
            aria-pressed={value === option.value}
            onClick={() => {
              onChange(option.value);
              if (pickerRef.current) pickerRef.current.open = false;
            }}
            key={option.value}
          >
            <span>
              {option.label}
              {option.description && <small>{option.description}</small>}
            </span>
            {value === option.value && <Check size={16} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </details>
  );
}

export function VideoManager() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const formRef = useRef<HTMLFormElement>(null);
  const categoryPickerRef = useRef<HTMLDetailsElement>(null);
  const editingThumbnailInputRef = useRef<HTMLInputElement>(null);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null);
  const lastDeleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [videoPage, setVideoPage] = useState(1);
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [folderId, setFolderId] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingDescription, setEditingDescription] = useState("");
  const [editingCategory, setEditingCategory] = useState("");
  const [editingFolderId, setEditingFolderId] = useState("");
  const [editingVisibility, setEditingVisibility] = useState("public");
  const [editingThumbnailFile, setEditingThumbnailFile] = useState<File | null>(null);
  const [editingThumbnailPreviewUrl, setEditingThumbnailPreviewUrl] = useState<string | null>(null);
  const editingThumbnailPreviewUrlRef = useRef<string | null>(null);
  const [editingThumbnailError, setEditingThumbnailError] = useState("");
  const [videoActionBusy, setVideoActionBusy] = useState(false);
  const [videoActionError, setVideoActionError] = useState("");
  const [videoActionNotice, setVideoActionNotice] = useState("");
  const [deletingVideo, setDeletingVideo] = useState<Video | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const [folderResult, videoResult, categoryResult] = await Promise.all([
      supabase.from("folders").select("id,name").order("name"),
      supabase.from("videos").select("id,title,description,category,folder_id,visibility,thumbnail_path,created_at").order("created_at", { ascending: false }).limit(200),
      supabase.from("videos").select("category").not("category", "is", null).order("category"),
    ]);
    const queryError = folderResult.error ?? videoResult.error ?? categoryResult.error;
    if (queryError) setError(queryError.message);
    else {
      setError("");
      setFolders((folderResult.data ?? []) as Folder[]);
      setVideos((videoResult.data ?? []) as Video[]);
      setCategoryOptions([...new Set((categoryResult.data ?? [])
        .map(({ category }) => category?.trim())
        .filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)));
    }
  }, [supabase]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase) return;
      const [folderResult, videoResult, categoryResult] = await Promise.all([
        supabase.from("folders").select("id,name").order("name"),
        supabase.from("videos").select("id,title,description,category,folder_id,visibility,thumbnail_path,created_at").order("created_at", { ascending: false }).limit(200),
        supabase.from("videos").select("category").not("category", "is", null).order("category"),
      ]);
      if (cancelled) return;
      const queryError = folderResult.error ?? videoResult.error ?? categoryResult.error;
      if (queryError) setError(queryError.message);
      else {
        setError("");
        setFolders((folderResult.data ?? []) as Folder[]);
        setVideos((videoResult.data ?? []) as Video[]);
        setCategoryOptions([...new Set((categoryResult.data ?? [])
          .map(({ category }) => category?.trim())
          .filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)));
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [supabase]);

  useEffect(() => {
    return () => {
      if (editingThumbnailPreviewUrlRef.current) {
        URL.revokeObjectURL(editingThumbnailPreviewUrlRef.current);
        editingThumbnailPreviewUrlRef.current = null;
      }
    };
  }, []);

  const closeDeleteModal = useCallback(() => {
    if (deleteBusy) return;
    setDeletingVideo(null);
    setDeleteError("");
    lastDeleteTriggerRef.current?.focus();
  }, [deleteBusy]);

  useEffect(() => {
    if (!deletingVideo) return;
    cancelDeleteButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeDeleteModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDeleteModal, deletingVideo]);

  function revokePreviewUrl() {
    if (editingThumbnailPreviewUrlRef.current) {
      URL.revokeObjectURL(editingThumbnailPreviewUrlRef.current);
      editingThumbnailPreviewUrlRef.current = null;
    }
    setEditingThumbnailPreviewUrl(null);
  }

  function clearEditingThumbnail() {
    revokePreviewUrl();
    setEditingThumbnailFile(null);
    setEditingThumbnailError("");
    if (editingThumbnailInputRef.current) {
      editingThumbnailInputRef.current.value = "";
    }
  }

  function handleEditingThumbnailChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    revokePreviewUrl();
    if (!file) {
      setEditingThumbnailFile(null);
      setEditingThumbnailError("");
      return;
    }
    const validationError = validateThumbnailFile(file);
    if (validationError) {
      setEditingThumbnailFile(null);
      setEditingThumbnailError(validationError);
      event.target.value = "";
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    editingThumbnailPreviewUrlRef.current = nextUrl;
    setEditingThumbnailPreviewUrl(nextUrl);
    setEditingThumbnailError("");
    setEditingThumbnailFile(file);
  }

  function resolveVideoThumb(video: Video) {
    return resolveVideoThumbnailUrl(
      video.id,
      video.thumbnail_path,
      (path) => supabase?.storage.from("thumbnails").getPublicUrl(path).data.publicUrl,
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    if (!supabase) { setError("Supabase is not configured."); return; }
    if (!folderId) { setError("Create a folder first, then assign the video to it."); return; }
    if (!videoFile) { setError("Choose a video file to upload."); return; }
    if ((!VIDEO_TYPES.includes(videoFile.type) && !/\.(mp4|webm|mov|m4v)$/i.test(videoFile.name)) || videoFile.size > MAX_VIDEO_SIZE) {
      setError("Choose an MP4, WebM, MOV, or M4V video no larger than 50 MB.");
      return;
    }
    if (thumbnail && (!IMAGE_TYPES.includes(thumbnail.type) || thumbnail.size > MAX_THUMBNAIL_SIZE)) {
      setError("Thumbnail must be JPG, PNG, or WebP and no larger than 5 MB.");
      return;
    }

    setBusy(true);
    let uploadedVideoPath: string | null = null;
    let uploadedThumbnailPath: string | null = null;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in as an administrator to upload videos.");
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", userData.user.id).single();
      if (profileError) throw profileError;
      if (profile.role !== "admin") throw new Error("Only administrators can upload videos.");

      const contentType = getVideoContentType(videoFile);
      const uploadUrlResponse = await fetch("/api/videos/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: videoFile.name, contentType, fileSize: videoFile.size }),
      });
      const uploadDetails = await uploadUrlResponse.json() as {
        uploadUrl?: string;
        storagePath?: string;
        error?: string;
      };
      if (!uploadUrlResponse.ok || !uploadDetails.uploadUrl || !uploadDetails.storagePath) {
        throw new Error(uploadDetails.error ?? "Could not prepare the Cloudflare R2 upload.");
      }

      uploadedVideoPath = uploadDetails.storagePath;
      let videoUploadResponse: Response;
      try {
        videoUploadResponse = await fetch(uploadDetails.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": contentType },
          body: videoFile,
        });
      } catch {
        throw new Error(
          "The browser could not complete the upload to Cloudflare R2. This usually means the R2 bucket CORS policy does not allow PUT from this website origin with the Content-Type header. Check the browser console and the bucket CORS settings.",
        );
      }
      if (!videoUploadResponse.ok) {
        throw new Error(`Cloudflare R2 rejected the upload (HTTP ${videoUploadResponse.status}). Check the bucket CORS policy and R2 credentials in the server logs.`);
      }

      if (thumbnail) {
        uploadedThumbnailPath = `${userData.user.id}/${crypto.randomUUID()}-${safeFileName(thumbnail.name)}`;
        const { error: thumbnailUploadError } = await supabase.storage
          .from("thumbnails")
          .upload(uploadedThumbnailPath, thumbnail, { contentType: thumbnail.type, upsert: false });
        if (thumbnailUploadError) throw thumbnailUploadError;
      }

      const duration = await readDuration(videoFile);
      const { error: insertError } = await supabase.from("videos").insert({
        title: title.trim(),
        description: description.trim() || null,
        category: category.trim() || null,
        folder_id: folderId,
        user_id: userData.user.id,
        storage_path: uploadedVideoPath,
        thumbnail_path: uploadedThumbnailPath,
        duration,
        file_size: videoFile.size,
        visibility,
      });
      if (insertError) throw insertError;

      setTitle("");
      setDescription("");
      setCategory("");
      setCreatingCategory(false);
      setFolderId("");
      setVisibility("public");
      setVideoFile(null);
      setThumbnail(null);
      formRef.current?.reset();
      setVideoPage(1);
      setNotice("Video uploaded successfully.");
      await loadData();
    } catch (cause) {
      const primaryMessage = cause instanceof Error ? cause.message : "The video could not be uploaded.";
      const cleanupErrors: string[] = [];
      if (uploadedVideoPath) {
        try {
          const cleanupResponse = await fetch("/api/videos/cleanup-upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storagePath: uploadedVideoPath }),
          });
          const cleanupResult = await cleanupResponse.json() as { error?: string };
          if (!cleanupResponse.ok) {
            cleanupErrors.push(`R2 cleanup failed: ${cleanupResult.error ?? `HTTP ${cleanupResponse.status}`}.`);
          }
        } catch {
          cleanupErrors.push("The server could not complete R2 cleanup. Check the Vercel function logs.");
        }
      }
      if (uploadedThumbnailPath) {
        const { error: cleanupError } = await supabase.storage.from("thumbnails").remove([uploadedThumbnailPath]);
        if (cleanupError) cleanupErrors.push(cleanupError.message);
      }
      setError(cleanupErrors.length ? `${primaryMessage} Cleanup also failed: ${cleanupErrors.join("; ")}` : primaryMessage);
    } finally {
      setBusy(false);
    }
  }

  function startEditing(video: Video) {
    setEditingVideoId(video.id);
    setEditingTitle(video.title);
    setEditingDescription(video.description ?? "");
    setEditingCategory(video.category ?? "");
    setEditingFolderId(video.folder_id ?? "");
    setEditingVisibility(video.visibility);
    clearEditingThumbnail();
    setVideoActionError("");
    setVideoActionNotice("");
  }

  function cancelEditing() {
    setEditingVideoId(null);
    clearEditingThumbnail();
    setVideoActionError("");
  }

  async function saveVideo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVideoActionError("");
    setVideoActionNotice("");
    if (!supabase) { setVideoActionError("Supabase is not configured."); return; }
    if (!editingVideoId) return;
    if (!editingTitle.trim()) { setVideoActionError("Enter a video title."); return; }
    if (editingThumbnailFile) {
      const validationError = validateThumbnailFile(editingThumbnailFile);
      if (validationError) {
        setEditingThumbnailError(validationError);
        setVideoActionError(validationError);
        return;
      }
    }

    const targetVideoId = editingVideoId;
    setVideoActionBusy(true);
    try {
      const updatedCategory = editingCategory.trim() || null;
      const updatedVideo = {
        title: editingTitle.trim(),
        description: editingDescription.trim() || null,
        category: updatedCategory,
        folder_id: editingFolderId || null,
        visibility: editingVisibility,
      };
      const { error: updateError } = await supabase
        .from("videos")
        .update({ ...updatedVideo, updated_at: new Date().toISOString() })
        .eq("id", targetVideoId)
        .select("id")
        .single();
      if (updateError) throw updateError;

      setVideos((current) => current.map((video) => video.id === targetVideoId ? { ...video, ...updatedVideo } : video));
      if (updatedCategory) {
        setCategoryOptions((current) => [...new Set([...current, updatedCategory])].sort((a, b) => a.localeCompare(b)));
      }

      if (editingThumbnailFile) {
        const uploadUrlResponse = await fetch("/api/videos/thumbnail/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: targetVideoId,
            fileName: editingThumbnailFile.name,
            contentType: editingThumbnailFile.type,
            fileSize: editingThumbnailFile.size,
          }),
        });
        const uploadDetails = await uploadUrlResponse.json() as {
          uploadUrl?: string;
          thumbnailPath?: string;
          error?: string;
        };
        if (!uploadUrlResponse.ok || !uploadDetails.uploadUrl || !uploadDetails.thumbnailPath) {
          throw new Error(
            uploadDetails.error ?? "Detail video sudah disimpan, tetapi upload thumbnail ke R2 gagal disiapkan. Thumbnail lama tetap digunakan.",
          );
        }

        let putResponse: Response;
        try {
          putResponse = await fetch(uploadDetails.uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": editingThumbnailFile.type },
            body: editingThumbnailFile,
          });
        } catch {
          throw new Error(
            "Detail video sudah disimpan, tetapi upload thumbnail ke Cloudflare R2 gagal. Periksa CORS bucket R2. Thumbnail lama tetap digunakan.",
          );
        }
        if (!putResponse.ok) {
          throw new Error(
            `Detail video sudah disimpan, tetapi Cloudflare R2 menolak upload thumbnail (HTTP ${putResponse.status}). Thumbnail lama tetap digunakan.`,
          );
        }

        const commitResponse = await fetch("/api/videos/thumbnail/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: targetVideoId,
            thumbnailPath: uploadDetails.thumbnailPath,
          }),
        });
        const commitResult = await commitResponse.json() as {
          thumbnailPath?: string;
          error?: string;
        };
        if (!commitResponse.ok || !commitResult.thumbnailPath) {
          throw new Error(
            commitResult.error ?? "Detail video sudah disimpan, tetapi thumbnail baru gagal disimpan ke database. Thumbnail lama tetap digunakan.",
          );
        }

        const savedThumbnailPath = commitResult.thumbnailPath;
        setVideos((current) =>
          current.map((video) =>
            video.id === targetVideoId ? { ...video, thumbnail_path: savedThumbnailPath } : video,
          ),
        );
      }

      clearEditingThumbnail();
      setEditingVideoId(null);
      setVideoActionNotice(
        editingThumbnailFile
          ? "Detail video dan thumbnail berhasil diperbarui."
          : "Detail video berhasil diperbarui.",
      );
    } catch (cause) {
      setVideoActionError(cause instanceof Error ? cause.message : "The video could not be updated.");
    } finally {
      setVideoActionBusy(false);
    }
  }

  function openDeleteModal(video: Video, trigger: HTMLButtonElement) {
    lastDeleteTriggerRef.current = trigger;
    setDeletingVideo(video);
    setDeleteError("");
    setVideoActionError("");
    setVideoActionNotice("");
  }

  async function confirmDeleteVideo() {
    if (!deletingVideo || deleteBusy) return;

    setDeleteError("");
    setDeleteBusy(true);
    try {
      const response = await fetch("/api/videos/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId: deletingVideo.id }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setDeleteError(result.error ?? "Video gagal dihapus.");
        return;
      }

      const removedTitle = deletingVideo.title;
      const removedId = deletingVideo.id;
      setDeletingVideo(null);
      setVideos((current) => {
        const next = current.filter((item) => item.id !== removedId);
        const nextTotalPages = Math.max(1, Math.ceil(next.length / VIDEOS_PER_SLIDE));
        setVideoPage((page) => Math.min(page, nextTotalPages));
        return next;
      });
      if (editingVideoId === removedId) {
        clearEditingThumbnail();
        setEditingVideoId(null);
      }
      setVideoActionNotice(`Video "${removedTitle}" berhasil dihapus.`);
      lastDeleteTriggerRef.current?.focus();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Video gagal dihapus.");
    } finally {
      setDeleteBusy(false);
    }
  }

  function chooseCategory(value: string) {
    setCategory(value);
    setCreatingCategory(false);
    if (categoryPickerRef.current) categoryPickerRef.current.open = false;
  }

  const totalVideoPages = Math.max(1, Math.ceil(videos.length / VIDEOS_PER_SLIDE));
  const safeVideoPage = Math.min(videoPage, totalVideoPages);
  const pagedVideos = videos.slice(
    (safeVideoPage - 1) * VIDEOS_PER_SLIDE,
    safeVideoPage * VIDEOS_PER_SLIDE,
  );

  return (
    <div className="admin-workspace">
      <form ref={formRef} className="setup-card admin-form" onSubmit={submit}>
        <p className="eyebrow">New upload</p>
        <h2>Upload a video</h2>
        {error && <div className="notice" role="alert">{error}</div>}
        {notice && <div className="notice success" role="status">{notice}</div>}
        <div className="field"><label htmlFor="video-title">Video title</label><input id="video-title" required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} /></div>
        <div className="field"><label htmlFor="video-description">Description</label><textarea id="video-description" rows={3} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} /></div>
        <div className="field"><label htmlFor="video-file">Video file (MP4, WebM, MOV, or M4V · max 50 MB)</label><input id="video-file" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" required onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)} /></div>
        <div className="field"><label htmlFor="video-thumbnail">Thumbnail (optional, max 5 MB)</label><input id="video-thumbnail" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setThumbnail(event.target.files?.[0] ?? null)} /></div>
        <div className="form-grid">
          <div className="field">
            <label>Folder</label>
            <StyledDropdown
              label="Folder"
              value={folderId}
              placeholder="Select a folder"
              options={folders.map((folder) => ({ value: folder.id, label: folder.name }))}
              onChange={setFolderId}
            />
          </div>
          <div className="field">
            <label>Category</label>
            <details className="styled-picker" ref={categoryPickerRef}>
              <summary className="styled-picker-trigger" aria-label={`Category: ${creatingCategory ? "New category" : category || "Choose a category (optional)"}`}>
                <span>{creatingCategory ? "New category" : category || "Choose a category (optional)"}</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="styled-picker-menu" role="group" aria-label="Video categories">
                <button type="button" className="styled-picker-option" aria-pressed={!category && !creatingCategory} onClick={() => chooseCategory("")}>
                  <span>No category</span>
                  {!category && !creatingCategory && <Check size={16} aria-hidden="true" />}
                </button>
                {categoryOptions.map((option) => (
                  <button type="button" className="styled-picker-option" aria-pressed={category === option && !creatingCategory} onClick={() => chooseCategory(option)} key={option}>
                    <span>{option}</span>
                    {category === option && !creatingCategory && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
                <div className="styled-picker-divider" />
                <button
                  type="button"
                  className="styled-picker-add"
                  onClick={() => {
                    setCreatingCategory(true);
                    setCategory("");
                    if (categoryPickerRef.current) categoryPickerRef.current.open = false;
                  }}
                >
                  + Add a new category
                </button>
              </div>
            </details>
            {creatingCategory && (
              <>
                <label htmlFor="video-new-category">New category name</label>
                <input
                  id="video-new-category"
                  autoFocus
                  maxLength={80}
                  placeholder="Enter a new category"
                  required
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                />
              </>
            )}
            <p className="field-hint">Choose a saved category or add one to reuse next time.</p>
          </div>
        </div>
        <div className="field">
          <label>Visibility</label>
          <StyledDropdown
            label="Visibility"
            value={visibility}
            placeholder="Select visibility"
            options={[
              { value: "public", label: "Publik", description: "Terlihat oleh semua orang" },
              { value: "private", label: "Privat", description: "Hanya admin" },
            ]}
            onChange={(value) => setVisibility(value as "public" | "private")}
          />
        </div>
        <button className="auth-submit" disabled={busy}>{busy ? "Uploading video…" : "Upload video"}</button>
      </form>

      <section className="admin-list">
        <div className="section-heading"><div><p className="eyebrow">Recently added</p><h2>Videos</h2></div></div>
        {error && videos.length > 0 && <div className="notice" role="alert">{error}</div>}
        {videoActionError && <div className="notice" role="alert">{videoActionError}</div>}
        {videoActionNotice && <div className="notice success" role="status">{videoActionNotice}</div>}
        <div
          key={`admin-videos-slide-${safeVideoPage}`}
          className={`slide-stage slide-from-${slideDirection}`}
        >
        {pagedVideos.map((video) => {
          const currentThumb = resolveVideoThumb(video);
          return (
          <div className="admin-video-item" key={video.id}>
            <article className="admin-list-row admin-folder-row">
              <div className="admin-folder-info">
                <div className="admin-folder-thumb" aria-hidden="true">
                  {currentThumb ? <img src={currentThumb} alt="" /> : <span>V</span>}
                </div>
                <div><h3>{video.title}</h3><p>{folders.find((folder) => folder.id === video.folder_id)?.name ?? "Folder unavailable"}</p></div>
              </div>
              <div className="admin-row-actions">
                <span className={video.visibility === "public" ? "status-pill published" : "status-pill private"}>{video.visibility}</span>
                {video.folder_id && <Link href={`/admin/home/${video.folder_id}`} className="text-link">Open folder</Link>}
                <button type="button" className="video-admin-action" onClick={() => startEditing(video)} disabled={videoActionBusy || deleteBusy}>Edit</button>
                <button
                  type="button"
                  className="video-admin-action danger"
                  onClick={(event) => openDeleteModal(video, event.currentTarget)}
                  disabled={videoActionBusy || deleteBusy}
                >
                  Delete
                </button>
              </div>
            </article>
            {editingVideoId === video.id && (
              <form className="video-edit-form" onSubmit={saveVideo}>
                <h3>Edit video details</h3>
                <div className="field"><label htmlFor={`edit-video-title-${video.id}`}>Title</label><input id={`edit-video-title-${video.id}`} required maxLength={180} value={editingTitle} onChange={(event) => setEditingTitle(event.target.value)} /></div>
                <div className="field"><label htmlFor={`edit-video-description-${video.id}`}>Description</label><textarea id={`edit-video-description-${video.id}`} rows={3} maxLength={5000} value={editingDescription} onChange={(event) => setEditingDescription(event.target.value)} /></div>
                <div className="field"><label htmlFor={`edit-video-category-${video.id}`}>Category</label><input id={`edit-video-category-${video.id}`} maxLength={80} value={editingCategory} onChange={(event) => setEditingCategory(event.target.value)} /></div>
                <div className="field">
                  <label htmlFor={`edit-video-thumbnail-${video.id}`}>Thumbnail (opsional, JPG/PNG/WebP · maks 5 MB)</label>
                  <div className="video-thumbnail-preview-grid">
                    <div className="video-thumbnail-preview-card">
                      <span className="video-thumbnail-preview-label">Thumbnail saat ini</span>
                      <div className="video-thumbnail-preview-frame">
                        {currentThumb ? (
                          <img src={currentThumb} alt={`Thumbnail saat ini untuk ${video.title}`} />
                        ) : (
                          <span>Belum ada thumbnail</span>
                        )}
                      </div>
                    </div>
                    {editingThumbnailPreviewUrl && (
                      <div className="video-thumbnail-preview-card">
                        <span className="video-thumbnail-preview-label">Preview thumbnail baru</span>
                        <div className="video-thumbnail-preview-frame is-new">
                          <img src={editingThumbnailPreviewUrl} alt={`Preview thumbnail baru untuk ${video.title}`} />
                        </div>
                      </div>
                    )}
                  </div>
                  <input
                    ref={editingThumbnailInputRef}
                    id={`edit-video-thumbnail-${video.id}`}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={videoActionBusy}
                    onChange={handleEditingThumbnailChange}
                  />
                  {editingThumbnailError && <div className="notice" role="alert">{editingThumbnailError}</div>}
                  {editingThumbnailFile && (
                    <button
                      type="button"
                      className="video-admin-action video-thumbnail-reset"
                      onClick={clearEditingThumbnail}
                      disabled={videoActionBusy}
                    >
                      Batal pilih thumbnail baru
                    </button>
                  )}
                  <p className="field-hint">Biarkan kosong jika tetap ingin memakai thumbnail saat ini.</p>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label>Folder</label>
                    <StyledDropdown
                      label="Folder"
                      value={editingFolderId}
                      placeholder="No folder"
                      options={[
                        { value: "", label: "No folder" },
                        ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
                      ]}
                      onChange={setEditingFolderId}
                    />
                  </div>
                  <div className="field">
                    <label>Visibility</label>
                    <StyledDropdown
                      label="Visibility"
                      value={editingVisibility}
                      placeholder="Select visibility"
                      options={[
                        { value: "public", label: "Publik" },
                        { value: "private", label: "Privat" },
                      ]}
                      onChange={setEditingVisibility}
                    />
                  </div>
                </div>
                <div className="video-edit-actions">
                  <button className="auth-submit" disabled={videoActionBusy}>{videoActionBusy ? "Saving…" : "Save changes"}</button>
                  <button type="button" className="video-admin-action" onClick={cancelEditing} disabled={videoActionBusy}>Cancel</button>
                </div>
              </form>
            )}
          </div>
          );
        })}
        </div>
        <SlidePager
          currentPage={safeVideoPage}
          totalItems={videos.length}
          pageSize={VIDEOS_PER_SLIDE}
          itemLabel="video"
          onPageChange={(nextPage, direction) => {
            clearEditingThumbnail();
            setEditingVideoId(null);
            setSlideDirection(direction);
            setVideoPage(nextPage);
          }}
        />
        {!error && videos.length === 0 && <div className="empty-state"><p>No videos have been uploaded.</p></div>}
      </section>

      {deletingVideo && (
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
            aria-labelledby="delete-video-modal-title"
            aria-describedby="delete-video-modal-description"
          >
            <p className="eyebrow">Konfirmasi</p>
            <h2 id="delete-video-modal-title">Hapus video?</h2>
            <p id="delete-video-modal-description" className="admin-modal-copy">
              Video <strong>&ldquo;{deletingVideo.title}&rdquo;</strong> beserta file video dan thumbnail-nya
              akan dihapus permanen dari penyimpanan. Tindakan ini tidak bisa dibatalkan.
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
                onClick={() => void confirmDeleteVideo()}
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
