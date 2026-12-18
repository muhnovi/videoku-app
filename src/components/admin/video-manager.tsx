"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";

type Folder = { id: string; name: string };
type Video = { id: string; title: string; folder_id: string | null; visibility: string; created_at: string };
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const MAX_THUMBNAIL_SIZE = 5 * 1024 * 1024;
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function safeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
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

export function VideoManager() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const formRef = useRef<HTMLFormElement>(null);
  const categoryPickerRef = useRef<HTMLDetailsElement>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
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

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const [folderResult, videoResult, categoryResult] = await Promise.all([
      supabase.from("folders").select("id,name").order("name"),
      supabase.from("videos").select("id,title,folder_id,visibility,created_at").order("created_at", { ascending: false }).limit(50),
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

  useEffect(() => { void loadData(); }, [loadData]);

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

      uploadedVideoPath = `${userData.user.id}/${crypto.randomUUID()}-${safeFileName(videoFile.name)}`;
      const { error: videoUploadError } = await supabase.storage
        .from("videos")
        .upload(uploadedVideoPath, videoFile, { contentType: videoFile.type || "video/mp4", upsert: false });
      if (videoUploadError) throw videoUploadError;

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
      setNotice("Video uploaded successfully.");
      await loadData();
    } catch (cause) {
      const primaryMessage = cause instanceof Error ? cause.message : "The video could not be uploaded.";
      const cleanupErrors: string[] = [];
      if (uploadedVideoPath) {
        const { error: cleanupError } = await supabase.storage.from("videos").remove([uploadedVideoPath]);
        if (cleanupError) cleanupErrors.push(cleanupError.message);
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

  function chooseCategory(value: string) {
    setCategory(value);
    setCreatingCategory(false);
    if (categoryPickerRef.current) categoryPickerRef.current.open = false;
  }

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
          <div className="field"><label htmlFor="video-folder">Folder</label><select id="video-folder" value={folderId} onChange={(event) => setFolderId(event.target.value)} required><option value="" disabled>Select a folder</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></div>
          <div className="field">
            <label htmlFor="video-category">Category</label>
            <details className="category-picker" ref={categoryPickerRef}>
              <summary className="category-picker-trigger">
                <span>{creatingCategory ? "New category" : category || "Choose a category (optional)"}</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="category-picker-menu" aria-label="Video categories">
                <button type="button" className="category-picker-option" aria-pressed={!category && !creatingCategory} onClick={() => chooseCategory("")}>
                  <span>No category</span>
                  {!category && !creatingCategory && <Check size={16} aria-hidden="true" />}
                </button>
                {categoryOptions.map((option) => (
                  <button type="button" className="category-picker-option" aria-pressed={category === option && !creatingCategory} onClick={() => chooseCategory(option)} key={option}>
                    <span>{option}</span>
                    {category === option && !creatingCategory && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
                <div className="category-picker-divider" />
                <button
                  type="button"
                  className="category-picker-add"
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
        <div className="field"><label htmlFor="video-visibility">Visibility</label><select id="video-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value as "public" | "private")}><option value="public">Public</option><option value="private">Private (admins only)</option></select></div>
        <button className="auth-submit" disabled={busy}>{busy ? "Uploading video…" : "Upload video"}</button>
      </form>

      <section className="admin-list">
        <div className="section-heading"><div><p className="eyebrow">Recently added</p><h2>Videos</h2></div></div>
        {error && videos.length > 0 && <div className="notice" role="alert">{error}</div>}
        {videos.map((video) => (
          <article className="admin-list-row" key={video.id}>
            <div><h3>{video.title}</h3><p>{folders.find((folder) => folder.id === video.folder_id)?.name ?? "Folder unavailable"}</p></div>
            <div className="admin-row-actions"><span className="status-pill">{video.visibility}</span>{video.folder_id && <Link href={`/folder/${video.folder_id}`} className="text-link">Open folder</Link>}</div>
          </article>
        ))}
        {!error && videos.length === 0 && <div className="empty-state"><p>No videos have been uploaded.</p></div>}
      </section>
    </div>
  );
}
