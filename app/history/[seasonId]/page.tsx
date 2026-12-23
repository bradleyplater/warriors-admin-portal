import { notFound } from "next/navigation";
import {
  getHistorySeason,
  getSeason,
  listAwardEvenings,
  listGames,
  listOpponents,
  listPlayers,
} from "@/lib/repositories";
import { HISTORY_LIMITS } from "@/lib/schemas";
import {
  formatDay,
  seasonMvps,
  seasonRecord,
  timelineEvents,
} from "@/lib/history/timeline";
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  FieldErrors,
  PageHeader,
  SectionHeading,
} from "@/app/_ui";
import { playersForPicker } from "@/app/awards/players";
import { formatScore } from "@/app/games/GamesTable";
import { deleteHistoryEventAction } from "../actions";
import { ConfirmButton } from "../ConfirmButton";
import { PhotoCard } from "../PhotoCard";
import { SeasonForm } from "./SeasonForm";

export default async function HistorySeasonPage({
  params,
}: {
  params: Promise<{ seasonId: string }>;
}) {
  const { seasonId } = await params;
  const season = await getHistorySeason(seasonId);
  if (!season) {
    notFound();
  }
  const [details, games, opponents, players, evenings] = await Promise.all([
    getSeason(seasonId),
    listGames(),
    listOpponents(),
    listPlayers(),
    listAwardEvenings(),
  ]);

  const playerNames = new Map(
    players.map((p) => [p._id, `${p.firstName} ${p.surname}`]),
  );
  const record = seasonRecord(games, seasonId);
  const mvps = seasonMvps(evenings, seasonId);
  const events = timelineEvents(
    season.events,
    new Map(games.map((game) => [game._id, game])),
    new Map(opponents.map((opponent) => [opponent._id, opponent])),
  );
  const full = events.length >= HISTORY_LIMITS.events;

  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <PageHeader
        back={{ href: "/history", label: "History" }}
        title={`History ${details?.name ?? seasonId}`}
        meta={
          season.visible ? (
            <Badge tone="success">Shown</Badge>
          ) : (
            <Badge>Hidden</Badge>
          )
        }
      />

      <section className="flex flex-col gap-4" aria-labelledby="events-heading">
        <SectionHeading
          count={`${events.length} of ${HISTORY_LIMITS.events}`}
          countTestId="history-event-count"
          actions={
            !full && (
              <ButtonLink href={`/history/${seasonId}/events/new`}>
                Add event
              </ButtonLink>
            )
          }
        >
          <span id="events-heading">Events</span>
        </SectionHeading>
        {events.length === 0 ? (
          <EmptyState>
            No events yet. They&apos;re shown newest first, whatever order you
            add them in.
          </EmptyState>
        ) : (
          <Card flush>
            <table className="wr-table">
              <thead>
                <tr>
                  <th className="w-24 sm:w-32">Date</th>
                  <th>Event</th>
                  <th className="wr-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map(({ event, day, game, problem }) => (
                  <tr key={event._id} data-testid="history-event">
                    <td className="wr-num">
                      {day ? formatDay(day) : "—"}
                      {event.dateLabel && (
                        <span className="block text-fg-secondary">
                          Shown as “{event.dateLabel}”
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="wr-strong">{event.title}</span>
                      {event.featured && (
                        <span className="t-label text-fg-secondary">
                          {" "}
                          · Highlighted
                        </span>
                      )}
                      {game && (
                        <span className="block">
                          <span className="wr-num">{formatScore(game)}</span> ·{" "}
                          {game.opponentName},{" "}
                          {game.game.location === "HOME" ? "home" : "away"}
                        </span>
                      )}
                      {problem && (
                        <FieldErrors messages={[`Can’t publish: ${problem}`]} />
                      )}
                      {event.text && (
                        <span className="block text-fg-secondary">
                          {event.text}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <ButtonLink
                          href={`/history/${seasonId}/events/${event._id}`}
                          variant="secondary"
                          size="sm"
                        >
                          Edit<span className="sr-only"> {event.title}</span>
                        </ButtonLink>
                        <ConfirmButton
                          action={deleteHistoryEventAction.bind(
                            null,
                            seasonId,
                            event._id,
                          )}
                          question={`Delete “${event.title}”? This can't be undone.`}
                        >
                          Delete<span className="sr-only"> {event.title}</span>
                        </ConfirmButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="season-heading">
        <SectionHeading>
          <span id="season-heading">Season</span>
        </SectionHeading>
        <Card>
          <SeasonForm season={season} players={playersForPicker(players)} />
        </Card>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="photo-heading">
        <SectionHeading>
          <span id="photo-heading">Photo</span>
        </SectionHeading>
        <PhotoCard
          owner={{ seasonId }}
          photo={season.photo}
          hint="The whole photo is shown, never cropped."
        />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="auto-heading">
        <SectionHeading>
          <span id="auto-heading">Filled in automatically</span>
        </SectionHeading>
        <Card data-testid="history-automatic">
          <dl className="m-0 grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-2">
            <dt className="t-label text-fg-secondary">Record</dt>
            <dd className="t-data m-0">
              {record
                ? `P ${record.games} · W ${record.wins} · D ${record.draws} · L ${record.losses}`
                : "No games yet"}
            </dd>
            <dt className="t-label text-fg-secondary">MVP</dt>
            <dd className="m-0">
              {mvps.length > 0
                ? mvps
                    .map(
                      ({ competition, playerId }) =>
                        `${playerNames.get(playerId) ?? playerId}${competition ? ` (${competition})` : ""}`,
                    )
                    .join(", ")
                : "Shown once the season's awards are announced"}
            </dd>
          </dl>
          <p className="wr-field__hint m-0 mt-4">
            Worked out from this season&apos;s games and awards. To change them,
            correct the game or the award.
          </p>
        </Card>
      </section>
    </div>
  );
}
