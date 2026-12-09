import { redactSensitiveData } from "./sanitize";

/**
 * Strictly enabled ONLY in development (`NODE_ENV === "development"`).
 * Cannot be overridden via URL parameters, LocalStorage, SessionStorage,
 * browser console globals, or NEXT_PUBLIC_* environment variables.
 *
 * In production builds, Next.js statically replaces `process.env.NODE_ENV`
 * with `"production"`, allowing the bundler to dead-code-eliminate dev logs.
 */
export const isDevLoggerEnabled = process.env.NODE_ENV === "development";

function formatPrefix(scope: string): string {
  return `[Shiftly:${scope}]`;
}

export const devLogger = {
  log(scope: string, message: string, data?: unknown): void {
    if (process.env.NODE_ENV !== "development") return;
    if (data !== undefined) {
      console.log(formatPrefix(scope), message, redactSensitiveData(data));
      return;
    }
    console.log(formatPrefix(scope), message);
  },

  warn(scope: string, message: string, data?: unknown): void {
    if (process.env.NODE_ENV !== "development") return;
    if (data !== undefined) {
      console.warn(formatPrefix(scope), message, redactSensitiveData(data));
      return;
    }
    console.warn(formatPrefix(scope), message);
  },

  error(scope: string, message: string, data?: unknown): void {
    if (process.env.NODE_ENV !== "development") return;
    if (data !== undefined) {
      console.error(formatPrefix(scope), message, redactSensitiveData(data));
      return;
    }
    console.error(formatPrefix(scope), message);
  },
};

let devSequence = 0;

export function generateDevRequestId(): string {
  if (process.env.NODE_ENV !== "development") return "";
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `req_${crypto.randomUUID().slice(0, 8)}`;
  }
  devSequence += 1;
  return `req_${Date.now().toString(36)}_${devSequence}`;
}
