import { describe, expect, it } from "@jest/globals";
import {
  formatLocalCalendarDate,
  getCollectionDate,
  isCachedCollectionSchedule,
  isCollection,
} from "@/utils/collections";

describe("collection data validation", () => {
  it("rejects malformed dates and non-finite identifiers", () => {
    expect(
      isCollection({ id: 1, title: "Refuse", start: "not-a-date" })
    ).toBe(false);
    expect(
      isCollection({ id: Number.POSITIVE_INFINITY, title: "Refuse", start: "2099-01-01" })
    ).toBe(false);
    expect(getCollectionDate("2025-02-30")).toBeNull();
  });

  it("rejects invalid entries in cached schedules", () => {
    expect(
      isCachedCollectionSchedule({
        refreshedAt: Date.now(),
        collections: [{ id: 1, title: "Refuse", start: "invalid" }],
      })
    ).toBe(false);
  });
});

describe("local calendar date formatting", () => {
  it("formats the local year, month, and day without UTC conversion", () => {
    const date = new Date(2025, 0, 2, 0, 15);

    expect(formatLocalCalendarDate(date)).toBe("2025-01-02");
  });
});
