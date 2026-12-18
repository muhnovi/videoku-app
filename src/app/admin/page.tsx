import Link from "next/link";
import { AdminGuard } from "@/components/admin/admin-guard";

export default function AdminDashboard() {
  return (
    <AdminGuard>
      <section className="page-shell">
        <p className="eyebrow">Administration</p>
        <h1 className="page-title">Dashboard</h1>
        <div className="admin-links">
          <Link href="/admin/videos" className="setup-card"><h3>Videos</h3><p>Upload and organize your video library.</p></Link>
          <Link href="/admin/folders" className="setup-card"><h3>Folders</h3><p>Create collections and upload their cover images.</p></Link>
        </div>
      </section>
    </AdminGuard>
  );
}
