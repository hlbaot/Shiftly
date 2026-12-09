import { extractApiErrorCode, getTranslatedErrorMessage } from "@/lib/error-helper";
import { notify, type NotificationOptions } from "@/lib/notifications";
import { apiLogger } from "./api-logger";

export interface HandleApiErrorParams {
  translateError: (key: string) => string;
  hasErrorKey: (key: string) => boolean;
  /** Developer-only label for dev console tracing (never shown to users). */
  context?: string;
  /** Optional notification options (e.g. `{ id }` to transition a loading toast). */
  notification?: NotificationOptions;
  /** When true, logs in development and returns the friendly message without popping a toast. */
  silent?: boolean;
}

/**
 * Centralized API Error Handler separating Developer Logs from User Notifications:
 *
 * 1. Developer Log (`apiLogger.error`): technical details in development only (no-op in production).
 * 2. User Notification (`notify.error`): non-technical, i18n-translated message with auto-deduplication.
 *    Never leaks raw backend messages, HTTP status codes, endpoints, Prisma errors, or stack traces.
 */
export function handleApiError(error: unknown, params: HandleApiErrorParams): string {
  apiLogger.error(error, params.context);

  const userMessage = getTranslatedErrorMessage(error, params.translateError, params.hasErrorKey);

  if (!params.silent) {
    const code = extractApiErrorCode(error);
    const dedupeId = params.notification?.id ?? (code ? `api-err:${code}` : `err:${userMessage}`);
    notify.error(userMessage, {
      ...params.notification,
      id: dedupeId,
    });
  }

  return userMessage;
}
