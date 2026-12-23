import { notFound } from "next/navigation";
import { getHistorySeason, getSeason } from "@/lib/repositories";
import { PageHeader } from "@/app/_ui";
import { updateHistoryEventAction } from "../../../actions";
import { EventForm } from "../EventForm";
import { gameOptions } from "../game-options";

export default async function EditHistoryEventPage({
  params,
}: {
  params: Promise<{ seasonId: string; eventId: string }>;
}) {
  const { seasonId, eventId } = await params;
  const historySeason = await getHistorySeason(seasonId);
  const event = historySeason?.events.find((e) => e._id === eventId);
  if (!event) {
    notFound();
  }
  const [season, games] = await Promise.all([
    getSeason(seasonId),
    gameOptions(seasonId, event.gameId),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{
          href: `/history/${seasonId}`,
          label: `History ${season?.name ?? seasonId}`,
        }}
        title="Edit event"
      />
      <EventForm
        seasonId={seasonId}
        event={event}
        games={games}
        action={updateHistoryEventAction.bind(null, seasonId, eventId)}
        submitLabel="Save event"
      />
    </div>
  );
}
