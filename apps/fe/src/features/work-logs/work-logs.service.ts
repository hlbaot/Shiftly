import type { WorkLogStatus } from "@shiftly/shared";
import type {
  ApiSuccessEnvelope,
  PaginatedApiSuccessEnvelope,
  PaginationMeta,
  WorkLogAuditRecord,
  WorkLogRecord,
} from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export type ReviewDecision = "APPROVE" | "REQUEST_CORRECTION" | "CORRECT";

export const workLogsService = {
  async getHourlyWage(
    params: { workDate: string; startTime: string; userId?: string },
    signal?: AbortSignal,
  ) {
    const { data } = await apiClient.get<ApiSuccessEnvelope<{ hourlyWage: number }>>(
      "/work-logs/hourly-wage",
      { params, signal },
    );
    return data.data.hourlyWage;
  },

  async list(params: {
    page?: number;
    limit?: number;
    employeeId?: string;
    from?: string;
    to?: string;
    status?: WorkLogStatus;
  }): Promise<{ items: WorkLogRecord[]; meta: PaginationMeta }> {
    const res = await apiClient.get<PaginatedApiSuccessEnvelope<WorkLogRecord>>("/work-logs", {
      params,
    });
    return {
      items: res.data.data,
      meta: res.data.meta,
    };
  },

  async calendar(
    params: {
      from: string;
      to: string;
      employeeId?: string;
    },
    signal?: AbortSignal,
  ): Promise<WorkLogRecord[]> {
    const res = await apiClient.get<ApiSuccessEnvelope<WorkLogRecord[]>>("/work-logs/calendar", {
      params,
      signal,
    });
    return res.data.data;
  },

  async create(payload: {
    userId?: string;
    workDate: string;
    startTime: string;
    endTime: string;
    unpaidBreakMinutes: number;
    employeeNote?: string;
  }): Promise<WorkLogRecord> {
    const res = await apiClient.post<ApiSuccessEnvelope<WorkLogRecord>>("/work-logs", payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      workDate?: string;
      startTime?: string;
      endTime?: string;
      unpaidBreakMinutes?: number;
      employeeNote?: string;
    },
  ): Promise<WorkLogRecord> {
    const res = await apiClient.patch<ApiSuccessEnvelope<WorkLogRecord>>(
      `/work-logs/${id}`,
      payload,
    );
    return res.data.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/work-logs/${id}`);
  },

  async review(
    id: string,
    payload: {
      decision: ReviewDecision;
      workDate?: string;
      startTime?: string;
      endTime?: string;
      unpaidBreakMinutes?: number;
      reviewerNote?: string;
    },
  ): Promise<WorkLogRecord> {
    const res = await apiClient.patch<ApiSuccessEnvelope<WorkLogRecord>>(
      `/work-logs/${id}/review`,
      payload,
    );
    return res.data.data;
  },

  async getAudits(id: string): Promise<WorkLogAuditRecord[]> {
    const res = await apiClient.get<ApiSuccessEnvelope<WorkLogAuditRecord[]>>(
      `/work-logs/${id}/audits`,
    );
    return res.data.data;
  },
};
