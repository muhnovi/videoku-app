import { AdminGuard } from "@/components/admin/admin-guard";
import { VideoManager } from "@/components/admin/video-manager";

export default function AdminVideosPage() {
  return (
    <AdminGuard>
      <section className="page-shell">
        <p className="eyebrow">Administration</p>
        <h1 className="page-title">Manage videos</h1>
        <VideoManager />
      </section>
    </AdminGuard>
  );
}
