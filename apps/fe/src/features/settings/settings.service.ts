import type { AppLocale } from "@shiftly/shared";
import type { ApiSuccessEnvelope, RestaurantSettings } from "@/types/api.types";
import { apiClient } from "@/lib/api-client";

export const settingsService = {
  async get(): Promise<RestaurantSettings> {
    const res = await apiClient.get<ApiSuccessEnvelope<RestaurantSettings>>("/settings");
    return res.data.data;
  },

  async update(payload: {
    name?: string;
    address?: string;
    phone?: string;
    defaultLocale?: AppLocale;
  }): Promise<RestaurantSettings> {
    const res = await apiClient.patch<ApiSuccessEnvelope<RestaurantSettings>>("/settings", payload);
    return res.data.data;
  },
};
