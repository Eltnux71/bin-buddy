import { describe, expect, it } from "@jest/globals";
import {
  formatLocalCalendarDate,
  getBinReminderDate,
  getBinType,
  getCollectionDate,
  isCachedCollectionSchedule,
  isCollection,
} from "@/utils/collections";

describe("collection data validation", () => {
  it("accepts the documented collection date formats and supported bin labels", () => {
    const timestamp = Date.UTC(2026, 2, 29, 9);
    const acceptedDates = [
      "2026-03-29",
      "2026-03-29T09:00",
      "2026-03-29T09:00:00.000Z",
      "2026-03-29T10:00:00+01:00",
      `/Date(${timestamp}+0000)/`,
      String(timestamp),
    ];

    for (const start of acceptedDates) {
      expect(getCollectionDate(start)).not.toBeNull();
    }

    expect(isCollection({ id: 1, title: "Refuse", start: acceptedDates[0] }))
      .toBe(true);
    expect(
      isCollection({
        id: 2,
        title: "Recycling",
        start: acceptedDates[0],
      })
    ).toBe(true);
    expect(getBinType("recycling collection")).toBe("Recycling");
    expect(getBinType("Refuse")).toBe("Refuse");
  });

  it("rejects malformed dates and non-finite identifiers", () => {
    expect(
      isCollection({ id: 1, title: "Refuse", start: "not-a-date" })
    ).toBe(false);
    expect(
      isCollection({ id: Number.POSITIVE_INFINITY, title: "Refuse", start: "2099-01-01" })
    ).toBe(false);
    expect(getCollectionDate("2025-02-30")).toBeNull();
    expect(getCollectionDate("12")).toBeNull();
    expect(
      isCollection({ id: 1.5, title: "Refuse", start: "2099-01-01" })
    ).toBe(false);
    expect(
      isCollection({
        id: 1,
        title: `Refuse${"\u0000"}`,
        start: "2099-01-01",
      })
    ).toBe(false);
    expect(
      isCollection({
        id: 1,
        title: "x".repeat(121),
        start: "2099-01-01",
      })
    ).toBe(false);
    expect(
      isCollection({
        id: 1,
        title: "Refuse",
        start: "2025-02-30T00:00:00Z",
      })
    ).toBe(false);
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
  it("parses date-only collection starts as local calendar dates", () => {
    const date = getCollectionDate("2026-03-29");

    expect(date).not.toBeNull();
    expect([date?.getFullYear(), date?.getMonth(), date?.getDate()]).toEqual([
      2026,
      2,
      29,
    ]);
  });

  it("formats the local year, month, and day without UTC conversion", () => {
    const date = new Date(2025, 0, 2, 0, 15);

    expect(formatLocalCalendarDate(date)).toBe("2025-01-02");
  });

  it("uses local calendar arithmetic across a daylight-saving boundary", () => {
    const reminder = getBinReminderDate(
      "2026-03-29",
      { day: "day-before", time: "19:00" },
      new Date(2026, 2, 28, 12, 0)
    );

    expect(reminder).not.toBeNull();
    expect([
      reminder?.getFullYear(),
      reminder?.getMonth(),
      reminder?.getDate(),
      reminder?.getHours(),
      reminder?.getMinutes(),
    ]).toEqual([2026, 2, 28, 19, 0]);
  });

  it("does not return a reminder time that has already passed today", () => {
    expect(
      getBinReminderDate(
        "2026-03-29",
        { day: "day-of", time: "19:00" },
        new Date(2026, 2, 29, 19, 0)
      )
    ).toBeNull();
  });
});
