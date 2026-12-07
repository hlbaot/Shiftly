import {
  aggregateMonthlyBaseWageKrw,
  aggregateMultiEmployeeBaseWageKrw,
  calculateBaseWageKrw,
} from "./money.util";

describe("money.util", () => {
  it("calculates exact integer KRW for 1 minute, 59 minutes, and 510 minutes", () => {
    // 1 minute: 10000 / 60 = 166.666... -> 167
    expect(calculateBaseWageKrw(1, 10000)).toBe(167);
    // 59 minutes: 59 * 10000 / 60 = 9833.333... -> 9833
    expect(calculateBaseWageKrw(59, 10000)).toBe(9833);
    // 510 minutes (8h 30m): 510 * 12000 / 60 = 102000
    expect(calculateBaseWageKrw(510, 12000)).toBe(102000);
    expect(calculateBaseWageKrw(270, 10000)).toBe(45000);
    expect(calculateBaseWageKrw(60, 10320)).toBe(10320);
  });

  it("handles odd hourly wages accurately without floating-point drift", () => {
    // 10030 KRW/h (2025 KR minimum wage):
    expect(calculateBaseWageKrw(1, 10030)).toBe(167); // 167.166...
    expect(calculateBaseWageKrw(59, 10030)).toBe(9863); // 9862.833...
    expect(calculateBaseWageKrw(510, 10030)).toBe(85255); // exact
    // 11333 KRW/h:
    expect(calculateBaseWageKrw(37, 11333)).toBe(6989); // 6988.683...
    expect(calculateBaseWageKrw(13, 9860)).toBe(2136); // 2136.333...
  });

  it("rounds exact .5 boundaries half-up", () => {
    expect(calculateBaseWageKrw(1, 30)).toBe(1); // 0.5 -> 1
    expect(calculateBaseWageKrw(1, 29)).toBe(0); // 0.4833... -> 0
    expect(calculateBaseWageKrw(30, 10001)).toBe(5001); // 5000.5 -> 5001
    expect(calculateBaseWageKrw(15, 10002)).toBe(2501); // 2500.5 -> 2501
    expect(calculateBaseWageKrw(45, 10002)).toBe(7502); // 7501.5 -> 7502
  });

  it("rounds once at the single-employee monthly aggregation level", () => {
    // Two 30m shifts @ 10001: individual shifts would round to 5001 + 5001 = 10002,
    // but monthly single-employee aggregation rounds once -> 10001.
    const sameRateTotal = aggregateMonthlyBaseWageKrw([
      { workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { workingMinutes: 30, hourlyWageSnapshot: 10001 },
    ]);
    expect(sameRateTotal).toBe(10001);

    // Mixed wage rates within a month (e.g. mid-month raise):
    // (30 * 10001 + 30 * 12001) / 60 = 660060 / 60 = 11001
    const mixedRateTotal = aggregateMonthlyBaseWageKrw([
      { workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { workingMinutes: 30, hourlyWageSnapshot: 12001 },
    ]);
    expect(mixedRateTotal).toBe(11001);

    // 1 min + 59 min @ 10030 = full 60 min -> exact 10030
    const complementaryTotal = aggregateMonthlyBaseWageKrw([
      { workingMinutes: 1, hourlyWageSnapshot: 10030 },
      { workingMinutes: 59, hourlyWageSnapshot: 10030 },
    ]);
    expect(complementaryTotal).toBe(10030);
  });

  it("sums per-employee rounded totals when aggregating across multiple employees", () => {
    // Emp A: 30m @ 10001 -> 5001; Emp B: 30m @ 10001 -> 5001
    // Store-wide monthly total must equal 5001 + 5001 = 10002 (matching sum of finalized items)
    const multiTotal = aggregateMultiEmployeeBaseWageKrw([
      { userId: "emp-a", workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { userId: "emp-b", workingMinutes: 30, hourlyWageSnapshot: 10001 },
    ]);
    expect(multiTotal).toBe(10002);

    // Emp A has two shifts (30m + 30m @ 10001 -> 10001), Emp B has 510m @ 12000 -> 102000
    const realisticTotal = aggregateMultiEmployeeBaseWageKrw([
      { userId: "emp-a", workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { userId: "emp-a", workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { userId: "emp-b", workingMinutes: 510, hourlyWageSnapshot: 12000 },
    ]);
    expect(realisticTotal).toBe(112001);
  });

  it("rejects negative or non-integer inputs", () => {
    expect(() => calculateBaseWageKrw(-1, 10000)).toThrow("INVALID_WORKING_MINUTES");
    expect(() => calculateBaseWageKrw(30.5, 10000)).toThrow("INVALID_WORKING_MINUTES");
    expect(() => calculateBaseWageKrw(30, -100)).toThrow("INVALID_HOURLY_WAGE");
    expect(() => calculateBaseWageKrw(30, 10000.5)).toThrow("INVALID_HOURLY_WAGE");
  });
});
