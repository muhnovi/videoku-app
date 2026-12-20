import { Suspense } from "react";
import { AdminGuard } from "@/components/admin/admin-guard";
import { AdminFolderDetailView } from "@/components/admin/admin-folder-detail-view";

type AdminFolderDetailProps = {
  params: Promise<{ id: string }>;
};

async function AdminFolderContent({ params }: AdminFolderDetailProps) {
  const { id } = await params;
  return <AdminFolderDetailView folderId={id} />;
}

export default function AdminFolderDetailPage({ params }: AdminFolderDetailProps) {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <section className="page-shell">
            <p className="eyebrow">Memuat folder admin</p>
            <h1 className="page-title">Collection</h1>
          </section>
        }
      >
        <AdminFolderContent params={params} />
      </Suspense>
    </AdminGuard>
  );
}
