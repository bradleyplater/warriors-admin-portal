import type { z } from "zod";
import type {
  AwardEvening,
  Game,
  HistoryTimeline,
  Opponent,
  Player,
  Season,
} from "../../schemas";
import { resolveActiveSeason } from "../../derived/season-order";
import {
  newestFirst,
  seasonMvps,
  seasonRecord,
  seasonStaff,
  timelineEvents,
} from "../../history/timeline";
import type { HistoryArtifactSchema } from "../schemas";

export type HistoryArtifact = z.infer<typeof HistoryArtifactSchema>;
type HistorySeasonArtifact = HistoryArtifact["seasons"][number];

// history.json (add-history-timeline design D6): everything the website's
// History page needs in one file. Hidden seasons are left out entirely, and
// blank fields are omitted. Records, scores and MVPs are worked out here, so
// they always agree with team.json, results.json and awards.json.
export function generateHistoryArtifact(
  history: HistoryTimeline,
  data: {
    seasons: Season[];
    games: Game[];
    opponents: Opponent[];
    players: Player[];
    awardEvenings: AwardEvening[];
  },
): HistoryArtifact {
  const seasonNames = new Map(data.seasons.map((s) => [s._id, s.name]));
  const gamesById = new Map(data.games.map((game) => [game._id, game]));
  const opponentsById = new Map(data.opponents.map((o) => [o._id, o]));
  const playersById = new Map(data.players.map((p) => [p._id, p]));
  const activeSeasonId = resolveActiveSeason(data.seasons)?._id;

  const { heading, text, photo } = history.intro;
  return {
    intro: {
      ...(heading && { heading }),
      ...(text && { text }),
      ...(photo && { photo: { key: photo.key, alt: photo.alt } }),
    },
    seasons: newestFirst(history.seasons)
      .filter((season) => season.visible)
      .map((season): HistorySeasonArtifact => {
        const name = seasonNames.get(season.seasonId) ?? season.seasonId;
        // Fails the whole publish, as results.json does for a missing
        // opponent: a silent gap would be harder to notice.
        const person = (playerId: string) => {
          const player = playersById.get(playerId);
          if (!player) {
            throw new Error(
              `History ${name} names player ${playerId}, who does not exist`,
            );
          }
          return { playerId, name: `${player.firstName} ${player.surname}` };
        };
        const record = seasonRecord(data.games, season.seasonId);

        return {
          season: name,
          ...(season.headline && { headline: season.headline }),
          inProgress: season.seasonId === activeSeasonId,
          ...(record && { record }),
          ...(season.captainId && { captain: person(season.captainId) }),
          alternates: season.alternateIds.map(person),
          staff: seasonStaff(season),
          mvps: seasonMvps(data.awardEvenings, season.seasonId).map(
            ({ competition, playerId }) => ({
              ...(competition && { competition }),
              ...person(playerId),
            }),
          ),
          ...(season.photo && {
            photo: {
              key: season.photo.key,
              alt: season.photo.alt,
              ...(season.photo.caption && { caption: season.photo.caption }),
            },
          }),
          events: timelineEvents(season.events, gamesById, opponentsById).map(
            ({ event, day, game, problem }) => {
              if (problem) {
                throw new Error(
                  `History ${name}, event "${event.title}": ${problem}`,
                );
              }
              return {
                date: day,
                ...(event.dateLabel && { dateLabel: event.dateLabel }),
                title: event.title,
                ...(event.text && { text: event.text }),
                featured: event.featured,
                ...(game && {
                  game: {
                    // results.json's `date`, which is how the website
                    // addresses a game report.
                    id: game.game.date.toISOString(),
                    opponent: game.opponentName,
                    location: game.game.location,
                    warriorsScore: game.team,
                    opponentScore: game.opponent,
                  },
                }),
              };
            },
          ),
        };
      }),
  };
}
