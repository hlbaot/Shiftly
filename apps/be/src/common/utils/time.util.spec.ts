import {
  calculateWorkingMinutes,
  getMonthDateRangeUtc,
  intervalsOverlap,
  isFutureActualWork,
  resolveKstShiftInterval,
} from "./time.util";

describe("time.util", () => {
  it("resolves overnight KST shifts onto UTC intervals", () => {
    const { startAt, endAt, grossMinutes } = resolveKstShiftInterval(
      "2026-05-15",
      "22:00",
      "03:00",
    );
    expect(grossMinutes).toBe(300);
    expect(startAt.toISOString()).toBe("2026-05-15T13:00:00.000Z");
    expect(endAt.toISOString()).toBe("2026-05-15T18:00:00.000Z");
    expect(calculateWorkingMinutes(grossMinutes, 30)).toBe(270);
  });

  it("rejects identical start and end times and invalid breaks", () => {
    expect(() => resolveKstShiftInterval("2026-05-15", "09:00", "09:00")).toThrow(
      "INVALID_TIME_RANGE",
    );
    expect(() => calculateWorkingMinutes(240, -5)).toThrow("INVALID_UNPAID_BREAK");
    expect(() => calculateWorkingMinutes(240, 240)).toThrow("INVALID_WORKING_DURATION");
  });

  it("allows back-to-back shifts and rejects overlapping shifts across midnight", () => {
    const first = resolveKstShiftInterval("2026-05-15", "22:00", "03:00");
    const backToBack = resolveKstShiftInterval("2026-05-16", "03:00", "07:00");
    const overlapping = resolveKstShiftInterval("2026-05-16", "02:30", "06:00");

    expect(intervalsOverlap(first.startAt, first.endAt, backToBack.startAt, backToBack.endAt)).toBe(
      false,
    );
    expect(
      intervalsOverlap(first.startAt, first.endAt, overlapping.startAt, overlapping.endAt),
    ).toBe(true);
  });

  it("detects future actual work records in Asia/Seoul", () => {
    const now = new Date("2026-05-15T06:00:00.000Z"); // 15:00 KST on 2026-05-15
    const past = resolveKstShiftInterval("2026-05-15", "09:00", "14:00");
    const futureToday = resolveKstShiftInterval("2026-05-15", "14:00", "18:00");
    const futureDate = resolveKstShiftInterval("2026-05-16", "09:00", "12:00");

    expect(isFutureActualWork("2026-05-15", past.endAt, now)).toBe(false);
    expect(isFutureActualWork("2026-05-15", futureToday.endAt, now)).toBe(true);
    expect(isFutureActualWork("2026-05-16", futureDate.endAt, now)).toBe(true);
  });

  it("computes exact month date bounds", () => {
    const { startDate, endDate } = getMonthDateRangeUtc(2026, 2);
    expect(startDate.toISOString().slice(0, 10)).toBe("2026-02-01");
    expect(endDate.toISOString().slice(0, 10)).toBe("2026-02-28");
  });
});
