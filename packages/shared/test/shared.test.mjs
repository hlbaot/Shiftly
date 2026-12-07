import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_CURRENCY,
  APP_TIMEZONE,
  PayrollPeriodStatus,
  SUPPORTED_LOCALES,
  UserRole,
  WorkLogStatus,
} from "../dist/index.js";

test("shared constants and enums match Shiftly specifications", () => {
  assert.equal(APP_TIMEZONE, "Asia/Seoul");
  assert.equal(APP_CURRENCY, "KRW");
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ko"]);
  assert.deepEqual(Object.values(UserRole), ["SUPER_ADMIN", "BUSINESS_OWNER", "EMPLOYEE"]);
  assert.deepEqual(Object.values(WorkLogStatus), [
    "PENDING",
    "CORRECTION_REQUESTED",
    "APPROVED",
  ]);
  assert.deepEqual(Object.values(PayrollPeriodStatus), ["OPEN", "FINALIZED", "PAID"]);
});
