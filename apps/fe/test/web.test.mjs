import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

function collectLeafKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test("web i18n message catalogs have full parity and required navigation keys", () => {
  const en = JSON.parse(fs.readFileSync(path.resolve("messages/en.json"), "utf8"));
  const ko = JSON.parse(fs.readFileSync(path.resolve("messages/ko.json"), "utf8"));

  assert.deepEqual(Object.keys(en.nav.employee), ["work", "salary", "profile"]);
  assert.deepEqual(Object.keys(ko.nav.employee), ["work", "salary", "profile"]);
  assert.deepEqual(Object.keys(en.nav.owner), [
    "dashboard",
    "employees",
    "calendar",
    "workLogs",
    "payroll",
    "settings",
  ]);
  assert.deepEqual(collectLeafKeys(en), collectLeafKeys(ko));
});
