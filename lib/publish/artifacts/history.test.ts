import { describe, expect, it } from "vitest";
import type {
  AwardEvening,
  Game,
  HistoryEvent,
  HistorySeason,
  HistoryTimeline,
  Opponent,
  Player,
  Season,
} from "../../schemas";
import { HistoryArtifactSchema } from "../schemas";
import { generateHistoryArtifact } from "./history";
import { generateResultsArtifact } from "./results";
import { generateTeamArtifact } from "./team";

const stamps = { createdAt: new Date(), updatedAt: new Date() };

const seasons: Season[] = ["24/25", "25/26", "26/27"].map((name) => ({
  _id: `SSN${name.replace("/", "")}`,
  name,
  ...stamps,
}));

const player = (_id: string, firstName: string, surname: string): Player => ({
  _id,
  firstName,
  surname,
  positions: ["Forward"],
  active: false,
  teamId: "TM551420",
  ...stamps,
});
const players = [
  player("PLR1", "Josh", "Turner"),
  player("PLR2", "Bradley", "Plater"),
];

const opponents: Opponent[] = [
  { _id: "OPN000001", name: "Blackburn Renegades", ...stamps },
];

function game(
  _id: string,
  date: string,
  [team, opponent]: [number, number],
  overrides: Partial<Game> = {},
): Game {
  return {
    _id,
    date: new Date(date),
    seasonId: "SSN2526",
    type: "LLIHC",
    location: "HOME",
    team: {
      id: "TM551420",
      roster: [{ playerId: "PLR1" }],
      goals: Array.from({ length: team }, (_, i) => ({
        _id: `GOL${i}`,
        scoredBy: "PLR1",
        minute: i,
        second: 0,
        type: "EVEN" as const,
      })),
      penalties: [],
    },
    opponentTeam: {
      opponentId: "OPN000001",
      goals: Array.from({ length: opponent }, (_, i) => ({
        _id: `OGL${i}`,
        scoredBy: "Unknown",
        minute: i,
        second: 0,
        type: "EVEN" as const,
      })),
      penalties: [],
    },
    ...stamps,
    ...overrides,
  };
}

const win = game("GME1", "2026-06-13T18:00:00Z", [5, 4]);
// Goals level, decided by a shootout.
const shootoutWin = game("GME2", "2026-05-09T18:00:00Z", [3, 2], {
  location: "AWAY",
});
shootoutWin.team.goals[2]!.type = "SO";
// 00:30 BST on the 11th is still the 10th in UTC.
const lateLoss = game("GME3", "2026-07-10T23:30:00Z", [0, 5]);
const games = [win, shootoutWin, lateLoss];

let nextId = 0;
const event = (overrides: Partial<HistoryEvent>): HistoryEvent => ({
  _id: `HEV${String(nextId++).padStart(6, "0")}`,
  title: "Title",
  featured: false,
  ...overrides,
});

const season = (overrides: Partial<HistorySeason> = {}): HistorySeason => ({
  seasonId: "SSN2526",
  visible: true,
  alternateIds: [],
  events: [],
  ...overrides,
});

const evening = (status: AwardEvening["status"]): AwardEvening => ({
  _id: "EVE2526",
  seasonId: "SSN2526",
  status,
  entries: [
    { _id: "AWD1", category: "mvp", competition: "BOTBC", winners: ["PLR2"] },
    { _id: "AWD2", category: "mvp", winners: ["PLR1"] },
    { _id: "AWD3", category: "captain", winners: ["PLR1"] },
  ],
  ...stamps,
});

function generate(
  timeline: Partial<HistoryTimeline>,
  data: { games?: Game[]; awardEvenings?: AwardEvening[] } = {},
) {
  const artifact = generateHistoryArtifact(
    { intro: {}, seasons: [], ...timeline },
    { seasons, games, opponents, players, awardEvenings: [], ...data },
  );
  expect(() => HistoryArtifactSchema.parse(artifact)).not.toThrow();
  return artifact;
}

describe("generateHistoryArtifact", () => {
  it("publishes an empty timeline", () => {
    expect(generate({})).toEqual({ intro: {}, seasons: [] });
  });

  it("publishes a full season", () => {
    const artifact = generate(
      {
        intro: {
          heading: "Heading",
          text: "Text",
          photo: { key: "history/intro/1.webp", alt: "Alt" },
        },
        seasons: [
          season({
            headline: "Unbeaten",
            captainId: "PLR1",
            alternateIds: ["PLR2"],
            coach: "Ivo Kairiss",
            manager: "Sandis Miljons",
            photo: { key: "history/SSN2526/1.webp", alt: "Alt", caption: "C" },
            events: [event({ gameId: "GME1", text: "Text" })],
          }),
        ],
      },
      { awardEvenings: [evening("announced")] },
    );
    expect(artifact).toEqual({
      intro: {
        heading: "Heading",
        text: "Text",
        photo: { key: "history/intro/1.webp", alt: "Alt" },
      },
      seasons: [
        {
          season: "25/26",
          headline: "Unbeaten",
          inProgress: false,
          record: { games: 3, wins: 2, draws: 0, losses: 1 },
          captain: { playerId: "PLR1", name: "Josh Turner" },
          alternates: [{ playerId: "PLR2", name: "Bradley Plater" }],
          staff: [
            { role: "Coach", name: "Ivo Kairiss" },
            { role: "Manager", name: "Sandis Miljons" },
          ],
          mvps: [
            { competition: "BOTB", playerId: "PLR2", name: "Bradley Plater" },
            { playerId: "PLR1", name: "Josh Turner" },
          ],
          photo: { key: "history/SSN2526/1.webp", alt: "Alt", caption: "C" },
          events: [
            {
              date: "2026-06-13",
              title: "Title",
              text: "Text",
              featured: false,
              game: {
                id: "2026-06-13T18:00:00.000Z",
                opponent: "Blackburn Renegades",
                location: "HOME",
                warriorsScore: 5,
                opponentScore: 4,
              },
            },
          ],
        },
      ],
    });
  });

  it("orders seasons and events newest first, using UK dates", () => {
    const artifact = generate({
      seasons: [
        season({ seasonId: "SSN2425" }),
        season({
          events: [
            event({ title: "typed", date: "2026-06-13" }),
            event({ title: "shootout", gameId: "GME2" }),
            event({ title: "late", gameId: "GME3" }),
            event({ title: "label", date: "2026-08-01", dateLabel: "Season" }),
            event({ title: "win", gameId: "GME1" }),
          ],
        }),
        season({ seasonId: "SSN2627" }),
      ],
    });
    expect(artifact.seasons.map((s) => [s.season, s.inProgress])).toEqual([
      ["26/27", true],
      ["25/26", false],
      ["24/25", false],
    ]);
    expect(
      artifact.seasons[1]!.events.map((e) => [e.title, e.date, e.dateLabel]),
    ).toEqual([
      ["label", "2026-08-01", "Season"],
      ["late", "2026-07-11", undefined],
      ["win", "2026-06-13", undefined],
      ["typed", "2026-06-13", undefined],
      ["shootout", "2026-05-09", undefined],
    ]);
  });

  it("agrees with team.json and results.json", () => {
    const [published] = generate({
      seasons: [season({ events: games.map((g) => event({ gameId: g._id })) })],
    }).seasons;
    const team = generateTeamArtifact(games, seasons).stats.find(
      (stats) => stats.season === "25/26",
    )!;
    expect(published!.record).toEqual({
      games: team.games,
      wins: team.wins,
      draws: team.draws,
      losses: team.losses,
    });
    const results = generateResultsArtifact(games, seasons, opponents);
    for (const { game: linked } of published!.events) {
      const result = results.find((r) => r.date === linked!.id)!;
      expect(linked).toEqual({
        id: result.date,
        opponent: result.opponentTeam,
        location: result.location,
        warriorsScore: result.score.warriorsScore,
        opponentScore: result.score.opponentScore,
      });
    }
  });

  it("picks up a corrected score without the event changing", () => {
    const seasonsOf = [season({ events: [event({ gameId: "GME1" })] })];
    const corrected = game("GME1", "2026-06-13T18:00:00Z", [6, 4]);
    const [published] = generate(
      { seasons: seasonsOf },
      { games: [corrected] },
    ).seasons;
    expect(published!.events[0]!.game!.warriorsScore).toBe(6);
  });

  it("leaves hidden seasons out completely, even broken ones", () => {
    const hidden = season({
      visible: false,
      captainId: "PLR9",
      events: [event({ gameId: "GME9" })],
    });
    expect(generate({ seasons: [hidden] }).seasons).toEqual([]);
  });

  it("omits blank fields, and the record before the first game", () => {
    expect(
      generate({ seasons: [season({ seasonId: "SSN2627" })] }).seasons,
    ).toEqual([
      {
        season: "26/27",
        inProgress: true,
        alternates: [],
        staff: [],
        mvps: [],
        events: [],
      },
    ]);
  });

  it("has no MVPs until the awards are announced", () => {
    for (const status of ["draft", "categories"] as const) {
      const [published] = generate(
        { seasons: [season()] },
        { awardEvenings: [evening(status)] },
      ).seasons;
      expect(published!.mvps).toEqual([]);
    }
  });

  it("fails clearly when a game or player is missing", () => {
    expect(() =>
      generate({
        seasons: [
          season({ events: [event({ title: "Gone", gameId: "GME9" })] }),
        ],
      }),
    ).toThrow('History 25/26, event "Gone": game GME9 does not exist');
    expect(() =>
      generate({ seasons: [season({ captainId: "PLR9" })] }),
    ).toThrow("History 25/26 names player PLR9, who does not exist");
  });
});
