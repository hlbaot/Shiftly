import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import { type ApiRequestKind, useApiLoadingStore } from "@/lib/api-loading-store";
import { extractApiErrorCode } from "@/lib/error-helper";
import { webEnv } from "@/lib/formatters";
import {
  type ApiLogMetadata,
  createApiLogMetadata,
  logApiError,
  logApiSuccess,
} from "@/logs";
import type { ApiSuccessEnvelope, AuthUserSummary, SessionResponseData } from "@/types/api.types";

type SessionOptions = { skipSessionRecovery?: boolean };
type SessionRequest = InternalAxiosRequestConfig &
  SessionOptions & {
    retried?: boolean;
    sessionVersion?: number;
    accessRevision?: number;
    trackedLoading?: ApiRequestKind;
    logMeta?: ApiLogMetadata;
  };

let sessionVersion = 0;
let accessRevision = 0;
let refreshPromise: Promise<SessionResponseData | null> | null = null;
let csrfRequest: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;
let onPasswordChangeRequired: (() => void) | null = null;

export function replaceSession(): void {
  sessionVersion += 1;
}

export function setAuthEventHandlers(handlers?: {
  onSessionExpired: () => void;
  onPasswordChangeRequired: () => void;
}): void {
  onSessionExpired = handlers?.onSessionExpired ?? null;
  onPasswordChangeRequired = handlers?.onPasswordChangeRequired ?? null;
}

async function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  // Tabs share the cookies. Serialize session changes when Web Locks is available.
  return typeof navigator !== "undefined" && navigator.locks
    ? await navigator.locks.request("shiftly-session", operation)
    : operation();
}

export const apiClient = axios.create({
  baseURL: webEnv.apiUrl,
  withCredentials: true,
});

const sessionEndpoints = new Set(["/auth/login", "/auth/refresh", "/auth/logout", "/auth/csrf"]);
const silentLoadingEndpoints = new Set(["/auth/csrf", "/auth/refresh"]);
const readOnlyMethods = new Set(["get", "head", "options"]);

function releaseLoading(request?: SessionRequest): void {
  if (!request?.trackedLoading) return;
  useApiLoadingStore.getState().finish(request.trackedLoading);
  request.trackedLoading = undefined;
}

function csrfValue(): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  if (webEnv.apiUrl.startsWith("/")) {
    const prefix = "shiftly_csrf=";
    const cookie = document.cookie
      .split(";")
      .map((entry) => entry.trim())
      .find((entry) => entry.startsWith(prefix));
    const value = cookie?.slice(prefix.length);
    return Promise.resolve(value ? decodeURIComponent(value) : null);
  }

  // With a separate API origin, only that origin can read the CSRF cookie.
  csrfRequest ??= apiClient
    .get<ApiSuccessEnvelope<{ csrfToken: string | null }>>("/auth/csrf")
    .then(({ data }) => data.data.csrfToken)
    .finally(() => {
      csrfRequest = null;
    });
  return csrfRequest;
}

apiClient.interceptors.request.use(async (config: SessionRequest) => {
  config.sessionVersion ??= sessionVersion;
  config.accessRevision = accessRevision;
  config.logMeta = createApiLogMetadata(config);
  const method = (config.method ?? "get").toLowerCase();
  if (!silentLoadingEndpoints.has(config.url ?? "") && !config.trackedLoading) {
    const kind: ApiRequestKind = readOnlyMethods.has(method) ? "query" : "mutation";
    config.trackedLoading = kind;
    useApiLoadingStore.getState().start(kind);
  }
  try {
    if (
      config.url !== "/auth/login" &&
      !readOnlyMethods.has(method) &&
      !config.headers.has("x-csrf-token")
    ) {
      const csrf = await csrfValue();
      if (config.sessionVersion !== sessionVersion) throw new axios.CanceledError();
      if (csrf) config.headers.set("x-csrf-token", csrf);
    }
    return config;
  } catch (error) {
    releaseLoading(config);
    logApiError(error, config.logMeta);
    throw error;
  }
});

function refreshSessionSingleFlight(): Promise<SessionResponseData | null> {
  const session = sessionVersion;
  refreshPromise ??= withSessionLock(async () => {
    if (session !== sessionVersion) return null;
    const csrf = await csrfValue();
    if (!csrf || session !== sessionVersion) return null;
    try {
      const { data } = await apiClient.post<ApiSuccessEnvelope<SessionResponseData>>(
        "/auth/refresh",
        undefined,
        {
          headers: { "x-csrf-token": csrf },
        },
      );
      if (session !== sessionVersion) return null;
      accessRevision += 1;
      return data.data;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status !== 401 && status !== 403) throw error;
      return null;
    }
  }).finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export async function restoreSession(): Promise<AuthUserSummary | null> {
  const config: AxiosRequestConfig & SessionOptions = { skipSessionRecovery: true };
  try {
    const { data } = await apiClient.get<ApiSuccessEnvelope<AuthUserSummary>>("/auth/me", config);
    return data.data;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status === 403) return null;
    if (status !== 401) throw error;
    return (await refreshSessionSingleFlight())?.user ?? null;
  }
}

export function startSession(payload: { username: string; password: string }) {
  return withSessionLock(async () => {
    const { data } = await apiClient.post<ApiSuccessEnvelope<SessionResponseData>>(
      "/auth/login",
      payload,
    );
    replaceSession();
    return data.data;
  });
}

export function endSession(): Promise<void> {
  return withSessionLock(async () => {
    const csrf = await csrfValue();
    if (csrf)
      await apiClient.post("/auth/logout", undefined, { headers: { "x-csrf-token": csrf } });
    replaceSession();
  });
}

apiClient.interceptors.response.use(
  (response) => {
    const request = response.config as SessionRequest | undefined;
    releaseLoading(request);
    logApiSuccess(response, request?.logMeta);
    return response;
  },
  async (error: unknown) => {
    const request = axios.isAxiosError(error) ? (error.config as SessionRequest | undefined) : undefined;
    if (request) {
      releaseLoading(request);
    }
    logApiError(error, request?.logMeta);
    if (!axios.isAxiosError(error)) throw error;
    if (
      !request ||
      request.skipSessionRecovery ||
      request.sessionVersion !== sessionVersion ||
      sessionEndpoints.has(request.url ?? "")
    )
      throw error;

    const code = extractApiErrorCode(error);
    if (code === "PASSWORD_CHANGE_REQUIRED") onPasswordChangeRequired?.();
    if (code === "ACCOUNT_DEACTIVATED" || code === "USER_NOT_FOUND") onSessionExpired?.();

    if (!request.retried && (code === "INVALID_ACCESS_TOKEN" || code === "UNAUTHORIZED")) {
      request.retried = true;
      request.headers.delete("x-csrf-token");
      // Late responses can refer to a cookie that has already been rotated.
      if (request.accessRevision !== accessRevision) return apiClient(request);
      const refreshed = await refreshSessionSingleFlight();
      if (request.sessionVersion !== sessionVersion) throw error;
      if (refreshed) return apiClient(request);
      onSessionExpired?.();
    }

    throw error;
  },
);
