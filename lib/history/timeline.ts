import { deriveScore } from "../derived/score";
import { deriveTeamSeasonStats } from "../derived/team-stats";
import { awardCompetitionLabel } from "../awards/display";
import { londonDate } from "../upcoming-games/time";
import type {
  AwardEvening,
  Game,
  HistoryEvent,
  HistorySeason,
  Opponent,
} from "../schemas";

// What the timeline works out rather than stores. Shared by the portal's
// season page and history.json, so the admin sees what will be published.

export interface TimelineGame {
  game: Game;
  opponentName: string;
  team: number;
  opponent: number;
}

export interface TimelineEvent {
  event: HistoryEvent;
  // The UK calendar date the event sits on, "YYYY-MM-DD". Empty when its
  // game is missing.
  day: string;
  game?: TimelineGame;
  // Set when the event can't be published, e.g. its game no longer exists.
  problem?: string;
}

export function describeGame(
  game: Game,
  opponents: Map<string, Opponent>,
): TimelineGame | null {
  const opponent = opponents.get(game.opponentTeam.opponentId);
  if (!opponent) return null;
  const score = deriveScore(game.team.goals, game.opponentTeam.goals);
  return {
    game,
    opponentName: opponent.name,
    team: score.team,
    opponent: score.opponent,
  };
}

// Newest first (design D2). On one day, later games come first and events
// with a typed date come after them, in the order they were added.
export function timelineEvents(
  events: HistoryEvent[],
  games: Map<string, Game>,
  opponents: Map<string, Opponent>,
): TimelineEvent[] {
  return events
    .map((event): TimelineEvent => {
      if (event.gameId === undefined) {
        return { event, day: event.date ?? "" };
      }
      const game = games.get(event.gameId);
      if (!game) {
        return {
          event,
          day: "",
          problem: `game ${event.gameId} does not exist`,
        };
      }
      const described = describeGame(game, opponents);
      if (!described) {
        return {
          event,
          day: londonDate(game.date),
          problem: `game ${game._id} has no opponent`,
        };
      }
      return { event, day: londonDate(game.date), game: described };
    })
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        (b.game?.game.date.getTime() ?? 0) - (a.game?.game.date.getTime() ?? 0),
    );
}

export interface SeasonRecord {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

// The same figures as team.json, or null before the season's first game.
export function seasonRecord(
  games: Game[],
  seasonId: string,
): SeasonRecord | null {
  const stats = deriveTeamSeasonStats(games, seasonId);
  if (stats.gamesPlayed === 0) return null;
  return {
    games: stats.gamesPlayed,
    wins: stats.wins,
    draws: stats.draws,
    losses: stats.losses,
  };
}

export interface SeasonMvp {
  // "BOTB" or "LLIHC"; absent for a club-wide MVP.
  competition?: string;
  playerId: string;
}

// Only from an announced evening, so the timeline can never give a winner
// away before the awards page does.
export function seasonMvps(
  evenings: AwardEvening[],
  seasonId: string,
): SeasonMvp[] {
  const evening = evenings.find((candidate) => candidate.seasonId === seasonId);
  if (evening?.status !== "announced") return [];
  return evening.entries
    .filter((entry) => entry.category === "mvp")
    .flatMap((entry) =>
      entry.winners.map((playerId) => ({
        ...(entry.competition && {
          competition: awardCompetitionLabel(entry.competition),
        }),
        playerId,
      })),
    );
}

const STAFF_ROLES = [
  ["coach", "Coach"],
  ["assistantCoach", "Assistant coach"],
  ["manager", "Manager"],
] as const;

export function seasonStaff(
  season: Pick<HistorySeason, "coach" | "assistantCoach" | "manager">,
): { role: string; name: string }[] {
  return STAFF_ROLES.flatMap(([field, role]) => {
    const name = season[field];
    return name ? [{ role, name }] : [];
  });
}

// Season ids carry the season's digits, so id order is season order.
export function newestFirst<T extends { seasonId: string }>(seasons: T[]): T[] {
  return [...seasons].sort((a, b) => b.seasonId.localeCompare(a.seasonId));
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

// "2026-06-13" → "13 Jun 2026".
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}
