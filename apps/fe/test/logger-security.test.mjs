import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

test("productionBrowserSourceMaps is explicitly disabled in next.config.ts", () => {
  const config = fs.readFileSync(path.resolve("next.config.ts"), "utf8");
  assert.match(config, /productionBrowserSourceMaps\s*:\s*false/);
});

test("client logger does not use browser storage, URL params, or global overrides", () => {
  const clientLogFiles = ["src/logs/logger.ts", "src/logs/api-logger.ts", "src/logs/index.ts"];
  const forbiddenPatterns = [
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bindexedDB\b/,
    /\bURLSearchParams\b/,
    /\bwindow\./,
    /\bglobalThis\./,
    /process\.env\.NEXT_PUBLIC_/,
  ];

  for (const relPath of clientLogFiles) {
    const raw = fs.readFileSync(path.resolve(relPath), "utf8");
    const source = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(source, pattern, `${relPath} must not match ${pattern}`);
    }
  }
});

test("src/logs/index.ts does not export server-logger and server-logger enforces server boundary", () => {
  const barrel = fs.readFileSync(path.resolve("src/logs/index.ts"), "utf8");
  assert.doesNotMatch(barrel, /server-logger/);

  const serverLogger = fs.readFileSync(path.resolve("src/logs/server-logger.ts"), "utf8");
  assert.match(serverLogger, /from\s+["']node:process["']/);
  assert.match(serverLogger, /typeof\s+window\s*!==\s*["']undefined["']/);
});

test("no log files in public/ and no public log viewer routes in src/app/", () => {
  const publicFiles = walkFiles(path.resolve("public"));
  const logFilesInPublic = publicFiles.filter((file) => /\.log$/i.test(file) || /[/\\]logs?[/\\]/i.test(file));
  assert.deepEqual(logFilesInPublic, []);

  const appFiles = walkFiles(path.resolve("src/app"));
  const logRoutes = appFiles.filter((file) => /[/\\](logs?|debug)[/\\]/i.test(file));
  assert.deepEqual(logRoutes, []);
});

test("error catalogs include user-friendly fallback keys for 5xx, 409, and network errors", () => {
  const requiredKeys = [
    "NETWORK_ERROR",
    "INTERNAL_SERVER_ERROR",
    "CONFLICT",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "GENERIC",
  ];
  for (const locale of ["en", "ko"]) {
    const catalog = JSON.parse(fs.readFileSync(path.resolve(`messages/${locale}.json`), "utf8"));
    for (const key of requiredKeys) {
      assert.equal(typeof catalog.errors[key], "string", `Missing errors.${key} in ${locale}.json`);
      assert.ok(catalog.errors[key].length > 0);
    }
  }
});
