import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { getCollections } from "@/services/councilApi";

jest.mock("@/utils/collections", () => ({
  formatLocalCalendarDate: jest
    .fn()
    .mockReturnValueOnce("2026-01-02")
    .mockReturnValueOnce("2026-02-01"),
  getUpcomingCollections: jest.fn((collections) => collections),
  isCollection: jest.fn(
    (value: unknown) =>
      typeof value === "object" &&
      value !== null &&
      "start" in value &&
      typeof value.start === "string" &&
      !Number.isNaN(Date.parse(value.start))
  ),
}));

describe("council collection API", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("uses local calendar dates for the request range", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue({
        ok: true,
        json: async () => [],
      } as Response);

    try {
      await getCollections("12345");

      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/12345/2026-01-02/2026-02-01")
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
