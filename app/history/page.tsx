import Link from "next/link";
import { getHistory, listSeasons } from "@/lib/repositories";
import { sortSeasonsAscending } from "@/lib/derived/season-order";
import { newestFirst } from "@/lib/history/timeline";
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
} from "@/app/_ui";
import { AddSeasonForm } from "./AddSeasonForm";
import { IntroForm } from "./IntroForm";
import { PhotoCard } from "./PhotoCard";

// No dynamic route segment, so Next would otherwise prerender this page at
// build time.
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const [history, seasons] = await Promise.all([getHistory(), listSeasons()]);
  const names = new Map(seasons.map((season) => [season._id, season.name]));
  const taken = new Set(history.seasons.map((season) => season.seasonId));
  // Newest first, so the season most likely to be next is preselected.
  const available = sortSeasonsAscending(seasons)
    .filter((season) => !taken.has(season._id))
    .reverse();

  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <PageHeader title="History">
        The club&apos;s timeline on the website, season by season. Changes
        appear after the next publish.
      </PageHeader>

      <section
        className="flex flex-col gap-4"
        aria-labelledby="seasons-heading"
      >
        <SectionHeading
          count={history.seasons.length}
          countTestId="history-season-count"
        >
          <span id="seasons-heading">Seasons</span>
        </SectionHeading>
        {history.seasons.length === 0 ? (
          <EmptyState>No seasons on the timeline yet.</EmptyState>
        ) : (
          <Card flush>
            <table className="wr-table">
              <thead>
                <tr>
                  <th className="w-24">Season</th>
                  <th>Headline</th>
                  <th>Website</th>
                  <th className="wr-right">Events</th>
                  <th className="wr-right w-24">Edit</th>
                </tr>
              </thead>
              <tbody>
                {newestFirst(history.seasons).map((season) => {
                  const name = names.get(season.seasonId) ?? season.seasonId;
                  return (
                    <tr
                      key={season.seasonId}
                      className="relative"
                      data-testid="history-season"
                    >
                      <td>
                        {/* Whole-row hit target, as on the awards list. */}
                        <Link
                          href={`/history/${season.seasonId}`}
                          className="absolute inset-0"
                          aria-label={`History ${name}`}
                        />
                        <span className="text-[color:var(--link)] underline underline-offset-[.15em]">
                          {name}
                        </span>
                      </td>
                      <td>
                        {season.headline ?? (
                          <span className="text-fg-secondary">—</span>
                        )}
                      </td>
                      <td>
                        {season.visible ? (
                          <Badge tone="success">Shown</Badge>
                        ) : (
                          <Badge>Hidden</Badge>
                        )}
                      </td>
                      <td className="wr-num wr-right">
                        {season.events.length}
                      </td>
                      <td className="wr-right">
                        <ButtonLink
                          href={`/history/${season.seasonId}`}
                          variant="secondary"
                          size="sm"
                          className="relative z-10"
                        >
                          Edit<span className="sr-only"> {name}</span>
                        </ButtonLink>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
        {available.length > 0 && (
          <Card>
            <AddSeasonForm key={available[0]!._id} seasons={available} />
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="intro-heading">
        <SectionHeading>
          <span id="intro-heading">Top of the page</span>
        </SectionHeading>
        <Card>
          <IntroForm intro={history.intro} />
        </Card>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="photo-heading">
        <SectionHeading>
          <span id="photo-heading">Main photo</span>
        </SectionHeading>
        <PhotoCard
          owner="intro"
          photo={history.intro.photo}
          hint="It fills its space on the website, so the edges may be cropped."
        />
      </section>
    </div>
  );
}
