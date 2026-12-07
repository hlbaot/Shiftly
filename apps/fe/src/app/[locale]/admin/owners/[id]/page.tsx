import { AdminBranchDetailView } from "@/features/admin/admin-branch-detail-view";

export default async function AdminBranchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminBranchDetailView ownerId={id} />;
}
