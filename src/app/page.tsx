import { hasSupabaseConfig } from "@/lib/supabase/client";
import { FolderLibrary } from "@/components/folder/folder-library";
import { CryptoDonationBanner } from "@/components/home/crypto-donation-banner";
import { SetupNotice } from "@/components/layout/setup-notice";

export default function Home() {
  return (
    <section className="page-shell home-folders">
      <header className="home-library-header">
        <div>
          <p className="eyebrow home-library-name">
            <span className="home-library-spark" aria-hidden="true" />
            Library Muhammad Noviyanto
          </p>
          <h1 className="page-title">Choose a folder</h1>
          <p className="page-lead">Open a collection to watch its videos.</p>
        </div>
        <p className="home-ai-label">
          <span className="home-ai-orbit" aria-hidden="true" />
          Animasi dibuat oleh AI
        </p>
      </header>
      {hasSupabaseConfig() ? (
        <>
          <FolderLibrary />
          <CryptoDonationBanner />
        </>
      ) : (
        <SetupNotice />
      )}
    </section>
  );
}
