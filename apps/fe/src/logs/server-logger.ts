import process from "node:process";
import { redactSensitiveData } from "./sanitize";
import type { ServerLogEntry } from "./types";

/**
 * Server-only structured logger for Next.js Server Components, Route Handlers,
 * and server-side utilities.
 *
 * Security boundaries:
 * - Importing `node:process` prevents bundling into Client Components at build time.
 * - Runtime check throws immediately if evaluated in a browser environment.
 * - ESLint (`no-restricted-imports`) blocks importing this module from client layers.
 * - Outputs structured JSON to server stdout/stderr (captured by Vercel Runtime Logs,
 *   restricted to authorized Developers/Administrators). Never writes to `public/`.
 */
if (typeof window !== "undefined") {
  throw new Error("server-logger is restricted to server-side execution only.");
}

function writeServerLog(
  level: ServerLogEntry["level"],
  event: string,
  context?: Record<string, unknown>,
  requestId?: string,
): void {
  const entry: ServerLogEntry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...(requestId ? { requestId } : {}),
    ...(context ? { context: redactSensitiveData(context) as Record<string, unknown> } : {}),
  };

  const line = `${JSON.stringify(entry)}\n`;
  if (level === "error") {
    process.stderr.write(line);
    return;
  }
  process.stdout.write(line);
}

export const serverLogger = {
  info(event: string, context?: Record<string, unknown>, requestId?: string): void {
    writeServerLog("info", event, context, requestId);
  },

  warn(event: string, context?: Record<string, unknown>, requestId?: string): void {
    writeServerLog("warn", event, context, requestId);
  },

  error(event: string, context?: Record<string, unknown>, requestId?: string): void {
    writeServerLog("error", event, context, requestId);
  },
};
