import type { ApiSuccessEnvelope, DashboardStatistics, DashboardSummary } from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<DashboardSummary>>("/dashboard/summary");
    return res.data.data;
  },

  async getStatistics(months = 6): Promise<DashboardStatistics> {
    const res = await apiClient.get<ApiSuccessEnvelope<DashboardStatistics>>(
      "/dashboard/statistics",
      { params: { months } },
    );
    return res.data.data;
  },
};
