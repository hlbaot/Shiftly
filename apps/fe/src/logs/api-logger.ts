import axios, { type AxiosRequestConfig, type AxiosResponse } from "axios";
import { devLogger, generateDevRequestId } from "./logger";
import { extractRequestIdFromHeaders, sanitizeEndpoint } from "./sanitize";
import type { ApiLogEntry, ApiLogMetadata } from "./types";

export type { ApiLogMetadata } from "./types";

interface ApiErrorPayload {
  code?: unknown;
  message?: unknown;
  details?: {
    reason?: unknown;
  };
}

function nowMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function computeResponseTimeMs(startedAt?: number): number {
  if (typeof startedAt !== "number") return 0;
  return Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);
}

function extractErrorDetails(error: unknown): {
  errorCode: string | null;
  errorReason: string | null;
  errorMessage: string | null;
} {
  if (axios.isCancel(error)) {
    return {
      errorCode: "REQUEST_CANCELED",
      errorReason: "Request was canceled before completion",
      errorMessage: null,
    };
  }

  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const data = error.response?.data;
    const apiCode = typeof data?.code === "string" ? data.code : null;
    const errorCode =
      apiCode ??
      error.code ??
      (error.response ? `HTTP_${error.response.status}` : "NETWORK_ERROR");

    const rawReason = data?.details?.reason;
    const errorReason =
      typeof rawReason === "string" && rawReason.trim().length > 0 ? rawReason.trim() : null;

    let errorMessage: string | null = null;
    if (typeof data?.message === "string") {
      errorMessage = data.message;
    } else if (Array.isArray(data?.message)) {
      errorMessage = data.message
        .filter((item): item is string => typeof item === "string")
        .join("; ");
    } else if (typeof error.message === "string" && error.message.length > 0) {
      errorMessage = error.message;
    }

    return { errorCode, errorReason, errorMessage };
  }

  if (error instanceof Error) {
    return {
      errorCode: error.name || "UNKNOWN_ERROR",
      errorReason: null,
      errorMessage: error.message || null,
    };
  }

  return {
    errorCode: "UNKNOWN_ERROR",
    errorReason: null,
    errorMessage: null,
  };
}

export function createApiLogMetadata(config?: AxiosRequestConfig): ApiLogMetadata | undefined {
  if (process.env.NODE_ENV !== "development") return undefined;
  void config;
  return {
    requestId: generateDevRequestId(),
    startedAt: nowMs(),
  };
}

export function logApiSuccess(response: AxiosResponse, meta?: ApiLogMetadata): void {
  if (process.env.NODE_ENV !== "development") return;

  const method = (response.config.method ?? "GET").toUpperCase();
  const endpoint = sanitizeEndpoint(response.config.url, response.config.baseURL);
  const statusCode = response.status;
  const requestId =
    extractRequestIdFromHeaders(response.headers) ?? meta?.requestId ?? generateDevRequestId();
  const responseTimeMs = computeResponseTimeMs(meta?.startedAt);

  const entry: ApiLogEntry = {
    endpoint,
    method,
    statusCode,
    requestId,
    responseTimeMs,
    timestamp: new Date().toISOString(),
  };

  devLogger.log("API", `${method} ${endpoint} -> ${statusCode} (${responseTimeMs}ms)`, entry);
}

export function logApiError(error: unknown, meta?: ApiLogMetadata | string): void {
  if (process.env.NODE_ENV !== "development") return;

  const contextLabel = typeof meta === "string" ? meta : undefined;
  const metaObj = typeof meta === "object" ? meta : undefined;
  const isAxios = axios.isAxiosError(error);
  const config = isAxios ? error.config : undefined;
  const method = (config?.method ?? "UNKNOWN").toUpperCase();
  const endpoint = sanitizeEndpoint(config?.url, config?.baseURL);
  const statusCode = isAxios ? (error.response?.status ?? null) : null;
  const requestId =
    (isAxios ? extractRequestIdFromHeaders(error.response?.headers) : null) ??
    metaObj?.requestId ??
    generateDevRequestId();
  const responseTimeMs = computeResponseTimeMs(metaObj?.startedAt);
  const { errorCode, errorReason, errorMessage } = extractErrorDetails(error);

  const entry: ApiLogEntry = {
    endpoint,
    method,
    statusCode,
    requestId,
    responseTimeMs,
    errorCode,
    errorReason,
    errorMessage,
    timestamp: new Date().toISOString(),
  };

  const scope = contextLabel ? `API:${contextLabel}` : "API";
  const statusLabel = statusCode !== null ? String(statusCode) : (errorCode ?? "NETWORK_ERROR");
  const summary = `${method} ${endpoint} -> ${statusLabel} (${responseTimeMs}ms)`;

  if (axios.isCancel(error) || (statusCode !== null && statusCode >= 400 && statusCode < 500)) {
    devLogger.warn(scope, summary, entry);
    return;
  }

  devLogger.error(scope, summary, entry);
}

export const apiLogger = {
  createMetadata: createApiLogMetadata,
  success: logApiSuccess,
  error: logApiError,
};
