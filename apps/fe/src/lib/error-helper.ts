import axios from "axios";

export function extractApiErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError<{ code?: unknown }>(error)) return null;
  const code = error.response?.data?.code;
  return typeof code === "string" ? code : null;
}

export function extractApiErrorReason(error: unknown): string | null {
  if (!axios.isAxiosError<{ details?: { reason?: unknown } }>(error)) return null;
  const reason = error.response?.data?.details?.reason;
  return typeof reason === "string" && reason.trim().length > 0 ? reason.trim() : null;
}

export function getTranslatedErrorMessage(
  error: unknown,
  translateError: (key: string) => string,
  hasErrorKey: (key: string) => boolean,
): string {
  const code = extractApiErrorCode(error);
  if (code && hasErrorKey(code)) return translateError(code);
  if (axios.isAxiosError(error) && !error.response) return translateError("NETWORK_ERROR");
  return translateError("GENERIC");
}
