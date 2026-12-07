import { MINUTES_PER_HOUR } from "@shiftly/shared";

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
  const rounded = (numerator + divisor / 2n) / divisor;
  return Number(rounded);
}

/**
 * Aggregates exact KRW base wage across multiple (workingMinutes, hourlyWageSnapshot) entries,
 * rounding once at the monthly payroll item level.
 */
export function aggregateMonthlyBaseWageKrw(
  entries: ReadonlyArray<{ workingMinutes: number; hourlyWageSnapshot: number }>,
): number {
  let totalNumerator = 0n;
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
  return Number((totalNumerator + divisor / 2n) / divisor);
}
