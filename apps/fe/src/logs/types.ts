export type LogLevel = "log" | "warn" | "error";

export interface ApiLogMetadata {
  requestId: string;
  startedAt: number;
}

export interface ApiLogEntry {
  endpoint: string;
  method: string;
  statusCode: number | null;
  requestId: string;
  responseTimeMs: number;
  errorCode?: string | null;
  errorReason?: string | null;
  errorMessage?: string | null;
  timestamp: string;
}

export interface ServerLogEntry {
  level: "info" | "warn" | "error";
  event: string;
  timestamp: string;
  requestId?: string;
  context?: Record<string, unknown>;
}
