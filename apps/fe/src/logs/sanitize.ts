const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|csrf|api[-_]?key|credential|jwt|session/i;

const REQUEST_ID_HEADERS = ["x-request-id", "x-correlation-id", "x-vercel-id", "request-id"];

export function sanitizeEndpoint(url?: string, baseURL?: string): string {
  const raw = (url ?? "").trim();
  if (!raw) return baseURL?.trim() || "/";

  const combined =
    raw.startsWith("http://") || raw.startsWith("https://")
      ? raw
      : `${(baseURL ?? "").replace(/\/+$/, "")}/${raw.replace(/^\/+/, "")}`;

  try {
    const parsed = new URL(combined, "http://localhost");
    for (const [key] of parsed.searchParams.entries()) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    const query = parsed.searchParams.toString();
    return query ? `${parsed.pathname}?${query}` : parsed.pathname;
  } catch {
    return raw.split("?")[0] || "/";
  }
}

export function extractRequestIdFromHeaders(headers: unknown): string | null {
  if (!headers || typeof headers !== "object") return null;

  // Support AxiosHeaders (.get) as well as plain record objects.
  const maybeGetter = headers as { get?: (name: string) => unknown };
  if (typeof maybeGetter.get === "function") {
    for (const name of REQUEST_ID_HEADERS) {
      const value = maybeGetter.get(name);
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
    }
  }

  const entries = Object.entries(headers as Record<string, unknown>);
  for (const name of REQUEST_ID_HEADERS) {
    const found = entries.find(([key]) => key.toLowerCase() === name);
    if (found && typeof found[1] === "string" && found[1].trim().length > 0) {
      return found[1].trim();
    }
  }

  return null;
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = redactSensitiveData(val, depth + 1);
    }
  }
  return sanitized;
}
