"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

type Folder = { id: string; name: string; slug: string; description: string | null; is_published: boolean; created_at: string };
const MAX_COVER_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function safeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
}

function makeSlug(value: string) {
  return value.normalize("NFKD").toLowerCase().trim().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function FolderManager() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const formRef = useRef<HTMLFormElement>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [published, setPublished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadFolders = useCallback(async () => {
    if (!supabase) return;
    const { data, error: queryError } = await supabase
      .from("folders")
      .select("id,name,slug,description,is_published,created_at")
      .order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    else {
      setError("");
      setFolders((data ?? []) as Folder[]);
    }
  }, [supabase]);

  useEffect(() => { void loadFolders(); }, [loadFolders]);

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
        const { error: uploadError } = await supabase.storage.from("folders").upload(coverPath, cover, { contentType: cover.type, upsert: false });
        if (uploadError) throw uploadError;
      }

      const { error: insertError } = await supabase.from("folders").insert({
        name: name.trim(),
        slug,
        description: description.trim() || null,
        thumbnail_path: coverPath,
        is_published: published,
        created_by: userData.user.id,
      });
      if (insertError) {
        if (coverPath) {
          const { error: cleanupError } = await supabase.storage.from("folders").remove([coverPath]);
          if (cleanupError) throw new Error(`${insertError.message}; failed to remove uploaded cover: ${cleanupError.message}`);
        }
        throw insertError;
      }

      setName("");
      setDescription("");
      setCover(null);
      setPublished(true);
      formRef.current?.reset();
      setNotice("Folder created successfully.");
      await loadFolders();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The folder could not be created.");
    } finally {
      setBusy(false);
    }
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
        <label className="check-field"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Publish this folder</label>
        <button className="auth-submit" disabled={busy}>{busy ? "Creating folder…" : "Create folder"}</button>
      </form>

      <section className="admin-list">
        <div className="section-heading"><div><p className="eyebrow">Library</p><h2>Folders</h2></div></div>
        {error && folders.length > 0 && <div className="notice" role="alert">{error}</div>}
        {folders.map((folder) => (
          <article className="admin-list-row" key={folder.id}>
            <div><h3>{folder.name}</h3><p>{folder.slug}{folder.description ? ` · ${folder.description}` : ""}</p></div>
            <span className={folder.is_published ? "status-pill published" : "status-pill"}>{folder.is_published ? "Published" : "Draft"}</span>
          </article>
        ))}
        {!error && folders.length === 0 && <div className="empty-state"><p>No folders have been created.</p></div>}
      </section>
    </div>
  );
}
