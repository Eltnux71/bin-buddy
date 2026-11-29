import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { getCollections } from "@/services/councilApi";
import { formatLocalCalendarDate } from "@/utils/collections";

describe("council collection API", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("uses local calendar dates for the request range", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-06-01T23:30:00.000Z"));
    const fromDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue({
        ok: true,
        json: async () => [],
      } as Response);

    try {
      await getCollections("12345");

      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(
          `/12345/${formatLocalCalendarDate(fromDate)}/${formatLocalCalendarDate(endDate)}`
        )
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects malformed entries instead of returning partial schedules", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [
        { id: 1, title: "Refuse", start: "2099-01-01" },
        { id: 2, title: "Recycling", start: "invalid" },
      ],
    } as Response);

    await expect(getCollections("12345")).rejects.toThrow(
      "The council API returned an invalid collection list."
    );
  });
});
