import { OwnerPayrollDetailView } from "@/features/payroll/owner-payroll-detail-view";

export default async function OwnerPayrollDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OwnerPayrollDetailView payrollId={id} />;
}
