import { describe, expect, it } from "vitest";
import {
  parseHistoryEventForm,
  parseHistoryIntroForm,
  parseHistorySeasonForm,
} from "./forms";

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const entry of [value].flat()) data.append(name, entry);
  }
  return data;
}

describe("parseHistoryIntroForm", () => {
  it("trims text and leaves blank fields out", () => {
    expect(
      parseHistoryIntroForm(form({ heading: "  From 1 — 5 ", text: " " })),
    ).toEqual({ ok: true, input: { heading: "From 1 — 5" } });
  });
});

describe("parseHistorySeasonForm", () => {
  const players = new Set(["A", "B", "C"]);
  const parse = (fields: Record<string, string | string[]>) =>
    parseHistorySeasonForm(form(fields), players);

  it("reads the leadership, skipping blank alternates", () => {
    expect(
      parse({
        visible: "on",
        captainId: "A",
        alternateIds: ["B", "", "C"],
        coach: "Ivo Kairiss",
        manager: "",
      }),
    ).toEqual({
      ok: true,
      input: {
        visible: true,
        captainId: "A",
        alternateIds: ["B", "C"],
        coach: "Ivo Kairiss",
      },
    });
  });

  it("is hidden unless ticked", () => {
    expect(parse({})).toEqual({
      ok: true,
      input: { visible: false, alternateIds: [] },
    });
  });

  it("refuses unknown players and a captain who is also an alternate", () => {
    expect(parse({ captainId: "Z", alternateIds: ["Y"] })).toEqual({
      ok: false,
      errors: {
        captainId: ["Choose a player from the list"],
        alternateIds: ["Choose players from the list"],
      },
    });
    expect(parse({ captainId: "A", alternateIds: ["A"] })).toEqual({
      ok: false,
      errors: { alternateIds: ["The captain can't also be an alternate"] },
    });
  });
});

describe("parseHistoryEventForm", () => {
  const games = new Set(["GME000001"]);
  const parse = (fields: Record<string, string>) =>
    parseHistoryEventForm(form(fields), games);

  it("keeps only the chosen kind's fields", () => {
    const both = {
      title: "Title",
      gameId: "GME000001",
      date: "2026-09-17",
      dateLabel: "2026",
    };
    expect(parse({ ...both, kind: "game", featured: "on" })).toEqual({
      ok: true,
      input: { title: "Title", gameId: "GME000001", featured: true },
    });
    expect(parse({ ...both, kind: "other" })).toEqual({
      ok: true,
      input: {
        title: "Title",
        date: "2026-09-17",
        dateLabel: "2026",
        featured: false,
      },
    });
  });

  it("needs one of the season's games, or a date, and a title", () => {
    const chooseGame = ["Choose one of this season's games"];
    expect(parse({ kind: "game", title: "x" })).toEqual({
      ok: false,
      errors: { gameId: chooseGame },
    });
    expect(parse({ kind: "game", gameId: "GME999999" })).toEqual({
      ok: false,
      errors: { gameId: chooseGame, title: ["Title is required"] },
    });
    expect(parse({ kind: "other", title: "x" })).toEqual({
      ok: false,
      errors: { date: ["Date is required"] },
    });
  });
});
