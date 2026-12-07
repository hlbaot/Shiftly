import { aggregateMonthlyBaseWageKrw, calculateBaseWageKrw } from "./money.util";

describe("money.util", () => {
  it("calculates exact KRW base wage for integer minutes", () => {
    expect(calculateBaseWageKrw(270, 10000)).toBe(45000);
    expect(calculateBaseWageKrw(60, 10320)).toBe(10320);
  });

  it("rounds once at monthly aggregation level", () => {
    const total = aggregateMonthlyBaseWageKrw([
      { workingMinutes: 30, hourlyWageSnapshot: 10001 },
      { workingMinutes: 30, hourlyWageSnapshot: 10001 },
    ]);
    expect(total).toBe(10001);
  });
});
