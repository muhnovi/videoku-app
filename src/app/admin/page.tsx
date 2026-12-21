import Link from "next/link";
import { AdminGuard } from "@/components/admin/admin-guard";

export default function AdminDashboard() {
  return (
    <AdminGuard>
      <section className="page-shell">
        <p className="eyebrow">Administration</p>
        <h1 className="page-title">Dashboard</h1>
        <div className="admin-links admin-links-four">
          <Link href="/admin/home" className="setup-card"><h3>Admin Home</h3><p>Browse all folders including drafts and private-only videos.</p></Link>
          <Link href="/admin/videos" className="setup-card"><h3>Videos</h3><p>Upload and organize your video library.</p></Link>
          <Link href="/admin/folders" className="setup-card"><h3>Folders</h3><p>Create collections and upload their cover images.</p></Link>
          <Link href="/admin/donations" className="setup-card"><h3>Donasi Crypto</h3><p>Kelola alamat wallet donasi yang tampil di Home pengunjung.</p></Link>
        </div>
        <div style={{ marginTop: 28 }}>
          <Link href="/" className="secondary-button">Lihat versi publik</Link>
        </div>
      </section>
    </AdminGuard>
  );
}
