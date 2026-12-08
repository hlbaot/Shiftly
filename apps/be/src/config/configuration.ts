import { randomBytes } from "node:crypto";

const developmentAccessSecret = randomBytes(32).toString("hex");

function configuredAccessSecret(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const secret = value.trim();
  if (!secret || secret === "replace-with-strong-access-secret-min-32-chars") return undefined;
  return secret;
}

export type CookieSameSite = "lax" | "strict" | "none";

export interface AppConfiguration {
  nodeEnv: string;
  port: number;
  frontendOrigins: string[];
  jwtAccessSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  cookieSecure: boolean;
  cookieSameSite: CookieSameSite;
}

export function validateEnv(raw: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = String(raw.NODE_ENV ?? "development");
  const portRaw = raw.PORT ?? "3001";
  const port = Number(portRaw);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT environment variable: ${String(portRaw)}`);
  }

  if (nodeEnv === "production") {
    const required = ["DATABASE_URL", "FRONTEND_ORIGINS"];
    for (const key of required) {
      const value = raw[key];
      if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`Missing required production environment variable: ${key}`);
      }
    }

    const accessSecret = configuredAccessSecret(raw.JWT_ACCESS_SECRET);
    if (!accessSecret || accessSecret.length < 16) {
      throw new Error(
        "Configure JWT_ACCESS_SECRET with a random secret of at least 16 characters in production",
      );
    }
  }

  const sameSite =
    typeof raw.COOKIE_SAME_SITE === "string" && raw.COOKIE_SAME_SITE.trim().length > 0
      ? raw.COOKIE_SAME_SITE.trim().toLowerCase()
      : "lax";
  if (!["lax", "strict", "none"].includes(sameSite)) {
    throw new Error(`Invalid COOKIE_SAME_SITE: ${sameSite}`);
  }
  const secure =
    typeof raw.COOKIE_SECURE === "string" && raw.COOKIE_SECURE.trim().length > 0
      ? raw.COOKIE_SECURE.trim().toLowerCase()
      : undefined;
  if (secure !== undefined && secure !== "true" && secure !== "false") {
    throw new Error("COOKIE_SECURE must be true or false");
  }
  if (
    (nodeEnv === "production" || sameSite === "none") &&
    !(secure === "true" || (secure === undefined && nodeEnv === "production"))
  ) {
    throw new Error("Secure cookies are required in production and with SameSite=None");
  }

  return raw;
}

export function loadConfiguration(): AppConfiguration {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const originsRaw =
    process.env.FRONTEND_ORIGINS ?? process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
  const frontendOrigins = originsRaw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const sameSiteRaw = (process.env.COOKIE_SAME_SITE?.trim() || "lax").toLowerCase();
  const cookieSameSite: CookieSameSite =
    sameSiteRaw === "strict" || sameSiteRaw === "none" ? sameSiteRaw : "lax";

  const secureRaw = process.env.COOKIE_SECURE?.trim().toLowerCase();
  const cookieSecure =
    secureRaw !== undefined && secureRaw.length > 0
      ? secureRaw === "true"
      : nodeEnv === "production";

  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 3001),
    frontendOrigins,
    jwtAccessSecret:
      configuredAccessSecret(process.env.JWT_ACCESS_SECRET) ?? developmentAccessSecret,
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? "15m",
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? "7d",
    cookieSecure,
    cookieSameSite,
  };
}
