import { AdminGuard } from "@/components/admin/admin-guard";
import { FolderManager } from "@/components/admin/folder-manager";

export default function AdminFoldersPage() {
  return (
    <AdminGuard>
      <section className="page-shell">
        <p className="eyebrow">Administration</p>
        <h1 className="page-title">Manage folders</h1>
        <FolderManager />
      </section>
    </AdminGuard>
  );
}
