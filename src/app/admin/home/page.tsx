import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AdminGuard } from "@/components/admin/admin-guard";
import { AdminFolderLibrary } from "@/components/admin/admin-folder-library";

export default function AdminHomePage() {
  return (
    <AdminGuard>
      <section className="page-shell home-folders admin-home">
        <header className="home-library-header">
          <div>
            <p className="eyebrow home-library-name admin-home-eyebrow">
              <ShieldCheck size={14} aria-hidden="true" />
              Admin Home · Semua koleksi
            </p>
            <h1 className="page-title">Choose a folder</h1>
            <p className="page-lead">
              Menampilkan semua folder (published &amp; draft) serta video private yang hanya terlihat oleh admin.
            </p>
          </div>
          <div className="admin-home-actions">
            <Link href="/admin/folders" className="video-admin-action">
              Kelola folder
            </Link>
            <Link href="/admin/videos" className="video-admin-action">
              Kelola video
            </Link>
            <Link href="/admin/donations" className="video-admin-action">
              Donasi crypto
            </Link>
            <Link href="/" className="video-admin-action">
              Lihat versi publik
            </Link>
          </div>
        </header>
        <AdminFolderLibrary />
      </section>
    </AdminGuard>
  );
}
