import { MINUTES_PER_HOUR } from "./constants";

/**
 * Exact integer KRW base wage computation using BigInt half-up rounding
 * to eliminate IEEE-754 floating-point drift.
 */
export function calculateBaseWageKrw(workingMinutes: number, hourlyWageKrw: number): number {
  if (!Number.isInteger(workingMinutes) || workingMinutes < 0) {
    throw new Error("INVALID_WORKING_MINUTES");
  }
  if (!Number.isInteger(hourlyWageKrw) || hourlyWageKrw < 0) {
    throw new Error("INVALID_HOURLY_WAGE");
  }

  const numerator = BigInt(workingMinutes) * BigInt(hourlyWageKrw);
  const divisor = BigInt(MINUTES_PER_HOUR);
  const rounded = (numerator + divisor / BigInt(2)) / divisor;
  return Number(rounded);
}

/**
 * Aggregates exact KRW base wage across one employee's (workingMinutes, hourlyWageSnapshot)
 * entries, rounding once at the employee monthly level with BigInt half-up rounding.
 */
export function aggregateMonthlyBaseWageKrw(
  entries: ReadonlyArray<{ workingMinutes: number; hourlyWageSnapshot: number }>,
): number {
  let totalNumerator = BigInt(0);
  for (const entry of entries) {
    if (!Number.isInteger(entry.workingMinutes) || entry.workingMinutes < 0) {
      throw new Error("INVALID_WORKING_MINUTES");
    }
    if (!Number.isInteger(entry.hourlyWageSnapshot) || entry.hourlyWageSnapshot < 0) {
      throw new Error("INVALID_HOURLY_WAGE");
    }
    totalNumerator += BigInt(entry.workingMinutes) * BigInt(entry.hourlyWageSnapshot);
  }

  const divisor = BigInt(MINUTES_PER_HOUR);
  return Number((totalNumerator + divisor / BigInt(2)) / divisor);
}

/**
 * Aggregates total KRW base wage across multiple employees by rounding once per employee
 * and summing each employee's rounded monthly total, so store-wide totals always match
 * the sum of individual employee payrolls and finalized payroll items.
 */
export function aggregateMultiEmployeeBaseWageKrw(
  entries: ReadonlyArray<{
    userId: string;
    workingMinutes: number;
    hourlyWageSnapshot: number;
  }>,
): number {
  const byUser = new Map<
    string,
    Array<{ workingMinutes: number; hourlyWageSnapshot: number }>
  >();

  for (const entry of entries) {
    const list = byUser.get(entry.userId);
    if (list) {
      list.push(entry);
    } else {
      byUser.set(entry.userId, [entry]);
    }
  }

  let total = 0;
  for (const userEntries of byUser.values()) {
    total += aggregateMonthlyBaseWageKrw(userEntries);
  }
  return total;
}
