import { describe, expect, it } from "vitest";
import { HistorySchema } from "./history";

const event = (id: number, overrides: object = {}) => ({
  _id: `HEV${String(id).padStart(6, "0")}`,
  title: "First derby win",
  gameId: "GME000001",
  featured: false,
  ...overrides,
});

const season = (seasonId: string, overrides: object = {}) => ({
  seasonId,
  visible: true,
  alternateIds: [],
  events: [],
  ...overrides,
});

function issues(seasons: unknown[], intro: object = {}) {
  const now = new Date();
  const result = HistorySchema.safeParse({
    _id: "HISTORY",
    intro,
    seasons,
    createdAt: now,
    updatedAt: now,
  });
  return (result.error?.issues ?? []).map(({ path, message }) => [
    path.join("."),
    message,
  ]);
}

const oneSeason = (overrides: object) => issues([season("SSN2526", overrides)]);
const oneEvent = (overrides: object) =>
  oneSeason({ events: [event(1, overrides)] });

describe("HistorySchema", () => {
  it("accepts an empty timeline and a full one", () => {
    expect(issues([])).toEqual([]);
    expect(
      issues(
        [
          season("SSN2526", {
            headline: "Unbeaten in the Lamp Lighters",
            captainId: "PLR000001",
            alternateIds: ["PLR000002", "PLR000003"],
            coach: "Ivo Kairiss",
            photo: { key: "history/SSN2526/1-a.webp", alt: "The captains" },
            events: [event(1), event(2), event(3)],
          }),
          season("SSN2425", { events: [event(4)] }),
        ],
        {
          heading: "From 1 — 5 to 15 — 1",
          photo: { key: "history/intro/1-a.webp", alt: "Three Warriors" },
        },
      ),
    ).toEqual([]);
  });

  it("rejects the same season or event id twice", () => {
    expect(issues([season("SSN2526"), season("SSN2526")])).toEqual([
      ["seasons.1.seasonId", "A season can only be on the timeline once"],
    ]);
    expect(
      issues([
        season("SSN2526", { events: [event(1)] }),
        season("SSN2425", { events: [event(1)] }),
      ]),
    ).toEqual([["seasons.1.events.0._id", "Events cannot repeat the same id"]]);
  });

  it("checks the leadership", () => {
    const at = "seasons.0.alternateIds";
    expect(oneSeason({ captainId: "A", alternateIds: ["A"] })).toEqual([
      [at, "The captain can't also be an alternate"],
    ]);
    expect(oneSeason({ alternateIds: ["A", "A"] })).toEqual([
      [at, "A player can only be listed once as an alternate"],
    ]);
    expect(oneSeason({ alternateIds: ["A", "B", "C", "D"] })).toEqual([
      [at, "A season can have at most 3 alternates"],
    ]);
  });

  it("allows 20 events and refuses 21", () => {
    const events = (n: number) => Array.from({ length: n }, (_, i) => event(i));
    expect(oneSeason({ events: events(20) })).toEqual([]);
    expect(oneSeason({ events: events(21) })).toEqual([
      ["seasons.0.events", "A season can have at most 20 events"],
    ]);
  });

  it("takes an event's date from a game or a typed date, never both or neither", () => {
    const at = "seasons.0.events.0";
    expect(oneEvent({ gameId: undefined, date: "2026-09-17" })).toEqual([]);
    expect(
      oneEvent({ gameId: undefined, date: "2025-08-17", dateLabel: "2025" }),
    ).toEqual([]);
    expect(oneEvent({ date: "2026-09-17" })).toEqual([
      [`${at}.date`, "An event about a game takes its date from the game"],
    ]);
    expect(oneEvent({ gameId: undefined })).toEqual([
      [`${at}.date`, "Date is required"],
    ]);
    expect(oneEvent({ dateLabel: "2025" })).toEqual([
      [
        `${at}.dateLabel`,
        "Only an event with a typed date can have a date label",
      ],
    ]);
    expect(oneEvent({ gameId: undefined, date: "2026-02-30" })).toEqual([
      [`${at}.date`, "Enter a real date"],
    ]);
  });

  it("limits text, and requires a title", () => {
    const at = "seasons.0.events.0";
    expect(oneEvent({ title: "  " })).toEqual([
      [`${at}.title`, "Title is required"],
    ]);
    expect(oneEvent({ text: "x".repeat(301) })).toEqual([
      [`${at}.text`, "Must be 300 characters or fewer"],
    ]);
    expect(
      oneEvent({
        gameId: undefined,
        date: "2026-09-17",
        dateLabel: "x".repeat(13),
      }),
    ).toEqual([[`${at}.dateLabel`, "Must be 12 characters or fewer"]]);
  });

  it("requires photo alt text, and a .webp key under the photo's own prefix", () => {
    const photo = (key: string, alt = "x") =>
      oneSeason({ photo: { key, alt } });
    expect(photo("history/SSN2526/1-a.webp", " ")).toEqual([
      ["seasons.0.photo.alt", "Description is required"],
    ]);
    const wrong = [
      [
        "seasons.0.photo.key",
        "Photo key must be a .webp file under history/SSN2526/",
      ],
    ];
    expect(photo("history/SSN2425/1-a.webp")).toEqual(wrong);
    expect(photo("history/SSN2526/1-a.jpg")).toEqual(wrong);
    expect(photo("home/slides/1-a.webp")).toEqual(wrong);
  });
});
