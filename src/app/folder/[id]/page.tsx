import { Suspense } from "react";
import { FolderDetailView } from "@/components/folder/folder-detail-view";

type FolderDetailProps = {
  params: Promise<{ id: string }>;
};

async function FolderContent({ params }: FolderDetailProps) {
  const { id } = await params;
  return <FolderDetailView folderId={id} />;
}

export default function FolderDetailPage({ params }: FolderDetailProps) {
  return (
    <Suspense fallback={<section className="page-shell"><p className="eyebrow">Loading folder</p><h1 className="page-title">Collection</h1></section>}>
      <FolderContent params={params} />
    </Suspense>
  );
}
