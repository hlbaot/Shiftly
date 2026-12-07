import type {
  AdminBranchDetail,
  AdminBranchEmployeeRow,
  AdminOwnerRecord,
  AdminSummary,
  ApiSuccessEnvelope,
  DashboardSummary,
  EmployeePayrollSummary,
  OwnerPayrollSummary,
  PayrollMonthlyHistoryEntry,
} from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const payrollService = {
  async getOwnerSummary(
    params?: { year?: number; month?: number },
    signal?: AbortSignal,
  ): Promise<OwnerPayrollSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<OwnerPayrollSummary>>("/payroll/summary", {
      params,
      signal,
    });
    return res.data.data;
  },

  async getEmployeeSummary(
    params?: { year?: number; month?: number },
    signal?: AbortSignal,
  ): Promise<EmployeePayrollSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<EmployeePayrollSummary>>(
      "/payroll/summary",
      {
        params,
        signal,
      },
    );
    return res.data.data;
  },

  async getMonthlyHistory(signal?: AbortSignal): Promise<PayrollMonthlyHistoryEntry[]> {
    const res = await apiClient.get<ApiSuccessEnvelope<PayrollMonthlyHistoryEntry[]>>(
      "/payroll/months",
      { signal },
    );
    return res.data.data;
  },
};

export type {
  AdminBranchDetail,
  AdminBranchEmployeeRow,
  AdminOwnerRecord,
  AdminSummary,
  DashboardSummary,
};
