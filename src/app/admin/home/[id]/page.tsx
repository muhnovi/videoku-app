import { Suspense } from "react";
import { AdminGuard } from "@/components/admin/admin-guard";
import { AdminFolderDetailView } from "@/components/admin/admin-folder-detail-view";

type AdminFolderDetailProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ video?: string | string[] }>;
};

async function AdminFolderContent({ params, searchParams }: AdminFolderDetailProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const rawVideo = resolvedSearchParams.video;
  const initialVideoId = typeof rawVideo === "string" ? rawVideo : Array.isArray(rawVideo) ? rawVideo[0] ?? null : null;
  return <AdminFolderDetailView folderId={id} initialVideoId={initialVideoId} />;
}

export default function AdminFolderDetailPage({ params, searchParams }: AdminFolderDetailProps) {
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
        <AdminFolderContent params={params} searchParams={searchParams} />
      </Suspense>
    </AdminGuard>
  );
}
