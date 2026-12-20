import { Suspense } from "react";
import { FolderDetailView } from "@/components/folder/folder-detail-view";

type FolderDetailProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ video?: string | string[] }>;
};

async function FolderContent({ params, searchParams }: FolderDetailProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const rawVideo = resolvedSearchParams.video;
  const initialVideoId = typeof rawVideo === "string" ? rawVideo : Array.isArray(rawVideo) ? rawVideo[0] ?? null : null;
  return <FolderDetailView folderId={id} initialVideoId={initialVideoId} />;
}

export default function FolderDetailPage({ params, searchParams }: FolderDetailProps) {
  return (
    <Suspense fallback={<section className="page-shell"><p className="eyebrow">Loading folder</p><h1 className="page-title">Collection</h1></section>}>
      <FolderContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
