import { hasSupabaseConfig } from "@/lib/supabase/client";
import { FolderLibrary } from "@/components/folder/folder-library";
import { SetupNotice } from "@/components/layout/setup-notice";

export default function Home() {
  return (
    <section className="page-shell home-folders">
      <p className="eyebrow">Your library</p>
      <h1 className="page-title">Choose a folder</h1>
      <p className="page-lead">Open a collection to watch its videos.</p>
      {hasSupabaseConfig() ? <FolderLibrary /> : <SetupNotice />}
    </section>
  );
}
