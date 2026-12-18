import { hasSupabaseConfig } from "@/lib/supabase/client";
import { SetupNotice } from "@/components/layout/setup-notice";
import { FolderLibrary as FolderLibraryContent } from "@/components/folder/folder-library";

export default function FolderLibrary() {
  return (
    <section className="page-shell">
      <p className="eyebrow">Collections</p>
      <h1 className="page-title">Folders</h1>
      {hasSupabaseConfig() ? <FolderLibraryContent /> : <SetupNotice />}
    </section>
  );
}
