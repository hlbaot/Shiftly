import type { PayrollItemPaymentStatus } from "@shiftly/shared";
import type {
  ApiSuccessEnvelope,
  EmployeePayrollSummary,
  OwnerPayrollSummary,
  PaginatedApiSuccessEnvelope,
  PaginationMeta,
  PayrollItemRecord,
} from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const payrollService = {
  async getEmployeeSummary(
    params: { year: number; month: number },
    signal?: AbortSignal,
  ): Promise<EmployeePayrollSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<EmployeePayrollSummary>>(
      "/payroll/summary",
      { params, signal },
    );
    return res.data.data;
  },

  async getOwnerSummary(
    params: { year: number; month: number; employeeId?: string },
    signal?: AbortSignal,
  ): Promise<OwnerPayrollSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<OwnerPayrollSummary>>("/payroll/summary", {
      params,
      signal,
    });
    return res.data.data;
  },

  async list(params: {
    page?: number;
    limit?: number;
    year?: number;
    month?: number;
    employeeId?: string;
    paymentStatus?: PayrollItemPaymentStatus;
  }): Promise<{ items: PayrollItemRecord[]; meta: PaginationMeta }> {
    const res = await apiClient.get<PaginatedApiSuccessEnvelope<PayrollItemRecord>>("/payroll", {
      params,
    });
    return {
      items: res.data.data,
      meta: res.data.meta,
    };
  },

  async getById(id: string): Promise<PayrollItemRecord> {
    const res = await apiClient.get<ApiSuccessEnvelope<PayrollItemRecord>>(`/payroll/${id}`);
    return res.data.data;
  },

  async finalize(payload: { year: number; month: number; employeeId?: string }): Promise<{
    period: { id: string; status: string };
    items: PayrollItemRecord[];
    idempotent: boolean;
  }> {
    const res = await apiClient.post<
      ApiSuccessEnvelope<{
        period: { id: string; status: string };
        items: PayrollItemRecord[];
        idempotent: boolean;
      }>
    >("/payroll/finalize", payload);
    return res.data.data;
  },

  async markPaid(id: string, paymentNote?: string): Promise<PayrollItemRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<PayrollItemRecord>>(
      `/payroll/${id}/mark-paid`,
      { paymentNote },
    );
    return res.data.data;
  },
};
