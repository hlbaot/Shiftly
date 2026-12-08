import type { AppLocale } from "@shiftly/shared";
import type {
  AdminBranchDetail,
  AdminOwnerRecord,
  AdminSummary,
  ApiSuccessEnvelope,
  PaginatedApiSuccessEnvelope,
  PaginationMeta,
} from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const adminService = {
  async getSummary(): Promise<AdminSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<AdminSummary>>("/admin/summary");
    return res.data.data;
  },

  async listOwners(params: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
    deletedOnly?: boolean;
  }): Promise<{ items: AdminOwnerRecord[]; meta: PaginationMeta }> {
    const res = await apiClient.get<PaginatedApiSuccessEnvelope<AdminOwnerRecord>>("/admin/owners", {
      params,
    });
    return {
      items: res.data.data,
      meta: res.data.meta,
    };
  },

  async getOwnerDetail(
    id: string,
    params?: { year?: number; month?: number },
  ): Promise<AdminBranchDetail> {
    const res = await apiClient.get<ApiSuccessEnvelope<AdminBranchDetail>>(`/admin/owners/${id}`, {
      params,
    });
    return res.data.data;
  },

  async createOwner(payload: {
    username: string;
    fullName?: string;
    email?: string;
    phone?: string;
    temporaryPassword: string;
    branchName: string;
    branchAddress?: string;
    branchPhone?: string;
    locale?: AppLocale;
  }): Promise<AdminOwnerRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<AdminOwnerRecord>>(
      "/admin/owners",
      payload,
    );
    return res.data.data;
  },

  async updateOwner(
    id: string,
    payload: {
      fullName?: string;
      email?: string;
      phone?: string;
      branchName?: string;
      branchAddress?: string;
      branchPhone?: string;
      locale?: AppLocale;
    },
  ): Promise<AdminOwnerRecord> {
    const res = await apiClient.patch<ApiSuccessEnvelope<AdminOwnerRecord>>(
      `/admin/owners/${id}`,
      payload,
    );
    return res.data.data;
  },

  async updateOwnerStatus(
    id: string,
    isActive: boolean,
    reason?: string,
  ): Promise<AdminOwnerRecord> {
    const res = await apiClient.patch<ApiSuccessEnvelope<AdminOwnerRecord>>(
      `/admin/owners/${id}/status`,
      {
        isActive,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      },
    );
    return res.data.data;
  },

  async resetOwnerPassword(id: string, temporaryPassword: string): Promise<AdminOwnerRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<AdminOwnerRecord>>(
      `/admin/owners/${id}/reset-password`,
      { temporaryPassword },
    );
    return res.data.data;
  },

  async deleteOwner(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.delete<ApiSuccessEnvelope<{ deleted: boolean; id: string }>>(
      `/admin/owners/${id}`,
    );
    return res.data.data;
  },

  async restoreOwner(id: string): Promise<AdminOwnerRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<AdminOwnerRecord>>(
      `/admin/owners/${id}/restore`,
    );
    return res.data.data;
  },
};
