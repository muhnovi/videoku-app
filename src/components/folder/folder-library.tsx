"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

type Folder = {
  id: string;
  name: string;
  description: string | null;
  thumbnail_path: string | null;
};

export function FolderLibrary() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadFolders() {
      if (!supabase) {
        setError("Supabase is not configured. Complete the setup guide first.");
        setLoading(false);
        return;
      }

      const { data, error: queryError } = await supabase
        .from("public_folders")
        .select("id,name,description,thumbnail_path")
        .order("created_at", { ascending: false });

      if (cancelled) return;
      if (queryError) setError(queryError.message);
      else setFolders((data ?? []) as Folder[]);
      setLoading(false);
    }

    void loadFolders();
    return () => { cancelled = true; };
  }, [supabase]);

  if (loading) {
    return <div className="folder-grid" aria-label="Loading folders">{[1, 2, 3].map((item) => <div className="folder-skeleton" key={item} />)}</div>;
  }

  if (error) {
    return <div className="notice" role="alert"><strong>Could not load folders.</strong><p>{error}</p></div>;
  }

  if (!folders.length) {
    return <div className="empty-state"><h3>No folders yet</h3><p>Published folders will appear here when they are added.</p></div>;
  }

  return (
    <div className="folder-grid">
      {folders.map((folder) => {
        const cover = folder.thumbnail_path
          ? /^https?:\/\//i.test(folder.thumbnail_path)
            ? folder.thumbnail_path
            : supabase?.storage.from("folders").getPublicUrl(folder.thumbnail_path).data.publicUrl
          : null;

        return (
          <Link href={`/folder/${folder.id}`} className="folder-card" key={folder.id}>
            <div className="folder-cover">
              {cover ? <img src={cover} alt="" /> : <span aria-hidden="true">V</span>}
            </div>
            <div className="folder-card-copy">
              <h2>{folder.name}</h2>
              <p>{folder.description || "A curated collection of videos."}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
