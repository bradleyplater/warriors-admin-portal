import { listGames, listOpponents } from "@/lib/repositories";
import { describeGame, formatDay } from "@/lib/history/timeline";
import { londonDate } from "@/lib/upcoming-games/time";
import { formatScore } from "@/app/games/GamesTable";
import type { GameOption } from "./EventForm";

// The season's games, newest first, plus the one an event already uses in
// case that game has since moved to another season.
export async function gameOptions(
  seasonId: string,
  currentGameId?: string,
): Promise<GameOption[]> {
  const [games, opponentList] = await Promise.all([
    listGames(),
    listOpponents(),
  ]);
  const opponents = new Map(opponentList.map((o) => [o._id, o]));
  return games
    .filter((game) => game.seasonId === seasonId || game._id === currentGameId)
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .flatMap((game) => {
      const described = describeGame(game, opponents);
      if (!described) return [];
      const venue = game.location === "HOME" ? "home" : "away";
      return [
        {
          id: game._id,
          label: `${formatDay(londonDate(game.date))} · ${described.opponentName}, ${venue} · ${formatScore(described)}`,
        },
      ];
    });
}
