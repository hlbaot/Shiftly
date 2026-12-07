import { OwnerEmployeeDetailView } from "@/features/employees/owner-employee-detail-view";

export default async function OwnerEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OwnerEmployeeDetailView employeeId={id} />;
}
