import { notFound } from "next/navigation";
import { getHistorySeason, getSeason } from "@/lib/repositories";
import { PageHeader } from "@/app/_ui";
import { createHistoryEventAction } from "../../../actions";
import { EventForm } from "../EventForm";
import { gameOptions } from "../game-options";

export default async function NewHistoryEventPage({
  params,
}: {
  params: Promise<{ seasonId: string }>;
}) {
  const { seasonId } = await params;
  if (!(await getHistorySeason(seasonId))) {
    notFound();
  }
  const [season, games] = await Promise.all([
    getSeason(seasonId),
    gameOptions(seasonId),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{
          href: `/history/${seasonId}`,
          label: `History ${season?.name ?? seasonId}`,
        }}
        title="Add event"
      />
      <EventForm
        seasonId={seasonId}
        games={games}
        action={createHistoryEventAction.bind(null, seasonId)}
        submitLabel="Add event"
      />
    </div>
  );
}
