import type { AppLocale } from "@shiftly/shared";
import type { ApiSuccessEnvelope, AuthUserSummary, SessionResponseData } from "@/types/api.types";
import {
  apiClient,
  endSession,
  restoreSession,
  replaceSession,
  startSession,
} from "@/lib/api-client";

export const authService = {
  async login(payload: { username: string; password: string }): Promise<SessionResponseData> {
    return startSession(payload);
  },

  restore: restoreSession,

  async logout(): Promise<void> {
    await endSession();
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<SessionResponseData> {
    const res = await apiClient.post<ApiSuccessEnvelope<SessionResponseData>>(
      "/auth/change-password",
      payload,
    );
    replaceSession();
    return res.data.data;
  },

  async getMe(): Promise<AuthUserSummary> {
    const res = await apiClient.get<ApiSuccessEnvelope<AuthUserSummary>>("/auth/me");
    return res.data.data;
  },

  async updatePreferences(locale: AppLocale): Promise<AuthUserSummary> {
    const res = await apiClient.patch<ApiSuccessEnvelope<AuthUserSummary>>(
      "/users/me/preferences",
      { locale },
    );
    return res.data.data;
  },

  async updateProfile(payload: {
    fullName?: string;
    phone?: string;
    email?: string;
  }): Promise<AuthUserSummary> {
    const res = await apiClient.patch<ApiSuccessEnvelope<AuthUserSummary>>(
      "/users/me/profile",
      payload,
    );
    return res.data.data;
  },
};
