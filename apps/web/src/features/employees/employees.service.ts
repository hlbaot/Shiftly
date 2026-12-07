import type { AppLocale } from "@shiftly/shared";
import type {
  ApiSuccessEnvelope,
  EmployeeSummary,
  PaginatedApiSuccessEnvelope,
  PaginationMeta,
  WageRateRecord,
} from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const employeesService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
  }): Promise<{ items: EmployeeSummary[]; meta: PaginationMeta }> {
    const res = await apiClient.get<PaginatedApiSuccessEnvelope<EmployeeSummary>>("/employees", {
      params,
    });
    return {
      items: res.data.data,
      meta: res.data.meta,
    };
  },

  async listForFilter(): Promise<EmployeeSummary[]> {
    const first = await employeesService.list({ page: 1, limit: 100 });
    const employees = [...first.items];
    for (let page = 2; page <= first.meta.totalPages; page += 1) {
      const { items } = await employeesService.list({ page, limit: 100 });
      employees.push(...items);
    }
    return employees;
  },

  async create(payload: {
    username: string;
    email?: string;
    fullName?: string;
    phone?: string;
    hourlyWage: number;
    temporaryPassword: string;
    locale?: AppLocale;
  }): Promise<EmployeeSummary> {
    const res = await apiClient.post<ApiSuccessEnvelope<EmployeeSummary>>("/employees", payload);
    return res.data.data;
  },

  async getById(id: string): Promise<EmployeeSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<EmployeeSummary>>(`/employees/${id}`);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      email?: string;
      fullName?: string;
      phone?: string;
      locale?: AppLocale;
    },
  ): Promise<EmployeeSummary> {
    const res = await apiClient.patch<ApiSuccessEnvelope<EmployeeSummary>>(
      `/employees/${id}`,
      payload,
    );
    return res.data.data;
  },

  async updateStatus(id: string, isActive: boolean, reason?: string): Promise<EmployeeSummary> {
    const res = await apiClient.patch<ApiSuccessEnvelope<EmployeeSummary>>(
      `/employees/${id}/status`,
      {
        isActive,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      },
    );
    return res.data.data;
  },

  async remove(id: string): Promise<{ id: string; deleted: boolean }> {
    const res = await apiClient.delete<ApiSuccessEnvelope<{ id: string; deleted: boolean }>>(
      `/employees/${id}`,
    );
    return res.data.data;
  },

  async resetPassword(id: string, temporaryPassword: string): Promise<void> {
    await apiClient.post(`/employees/${id}/reset-password`, { temporaryPassword });
  },

  async getWageRates(id: string): Promise<WageRateRecord[]> {
    const res = await apiClient.get<ApiSuccessEnvelope<WageRateRecord[]>>(
      `/employees/${id}/wage-rates`,
    );
    return res.data.data;
  },

  async addWageRate(
    id: string,
    payload: { hourlyWage: number; effectiveFrom?: string; note?: string },
  ): Promise<WageRateRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<WageRateRecord>>(
      `/employees/${id}/wage-rates`,
      payload,
    );
    return res.data.data;
  },
};
