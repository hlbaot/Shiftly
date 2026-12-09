import axios from "axios";

const TECHNICAL_PATTERN =
  /(\n\s*at\s+|AxiosError|PrismaClient|SyntaxError:|TypeError:|ReferenceError:|SQLSTATE|ECONNREFUSED|ENOTFOUND)/i;

export function extractApiErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError<{ code?: unknown }>(error)) return null;
  const code = error.response?.data?.code;
  return typeof code === "string" ? code : null;
}

export function extractApiErrorReason(error: unknown): string | null {
  if (!axios.isAxiosError<{ details?: { reason?: unknown } }>(error)) return null;
  const reason = error.response?.data?.details?.reason;
  if (typeof reason !== "string") return null;
  const trimmed = reason.trim();
  if (trimmed.length === 0 || trimmed.length > 300 || TECHNICAL_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function mapStatusToErrorKey(status?: number): string | null {
  if (typeof status !== "number") return null;
  if (status >= 500) return "INTERNAL_SERVER_ERROR";
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
      return "RATE_LIMIT_EXCEEDED";
    default:
      return null;
  }
}

export function getTranslatedErrorMessage(
  error: unknown,
  translateError: (key: string) => string,
  hasErrorKey: (key: string) => boolean,
): string {
  const code = extractApiErrorCode(error);
  if (code && hasErrorKey(code)) return translateError(code);

  if (axios.isAxiosError(error)) {
    if (
      !error.response ||
      error.code === "ERR_NETWORK" ||
      error.code === "ECONNABORTED" ||
      error.code === "ETIMEDOUT"
    ) {
      return translateError("NETWORK_ERROR");
    }

    const statusKey = mapStatusToErrorKey(error.response.status);
    if (statusKey && hasErrorKey(statusKey)) {
      return translateError(statusKey);
    }
  }

  return translateError("GENERIC");
}
