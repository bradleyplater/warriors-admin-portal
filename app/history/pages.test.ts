import { beforeEach, describe, expect, it, vi } from "vitest";

const { getHistorySeasonMock } = vi.hoisted(() => ({
  getHistorySeasonMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/repositories", () => ({
  getHistorySeason: getHistorySeasonMock,
}));
vi.mock("./actions", () => ({}));

import HistorySeasonPage from "./[seasonId]/page";
import NewHistoryEventPage from "./[seasonId]/events/new/page";
import EditHistoryEventPage from "./[seasonId]/events/[eventId]/page";

beforeEach(() => vi.clearAllMocks());

describe("history pages", () => {
  it("404 for a season that isn't on the timeline", async () => {
    getHistorySeasonMock.mockResolvedValue(null);
    const params = Promise.resolve({ seasonId: "SSN9998", eventId: "HEV1" });
    for (const page of [
      HistorySeasonPage,
      NewHistoryEventPage,
      EditHistoryEventPage,
    ]) {
      await expect(page({ params })).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });

  it("404 for an event that isn't in the season", async () => {
    getHistorySeasonMock.mockResolvedValue({ seasonId: "SSN2526", events: [] });
    await expect(
      EditHistoryEventPage({
        params: Promise.resolve({ seasonId: "SSN2526", eventId: "HEV999999" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
