import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { daysUntil } from "@/utils/dates";

describe("daysUntil", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("counts tomorrow as one day across the autumn clock change", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-10-25T12:00:00.000Z"));

    expect(daysUntil("2026-10-26")).toBe(1);
  });
});
