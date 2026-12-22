import type { Player } from "@/lib/schemas";

// Served through the portal's read-through route (app/players/[id]/photo)
// so previews work against both the local S3 emulator and the real bucket.
// The key in the query string changes on every upload, so the browser never
// shows a stale cached photo. 4:5 with a top-centred crop, matching the
// website's player page.
export function PlayerPhoto({
  player,
  width = 120,
}: {
  player: Player;
  width?: number;
}) {
  const height = Math.round((width * 5) / 4);
  if (!player.photo) {
    return (
      <span
        className="t-label inline-flex items-center justify-center border border-dashed border-hairline text-fg-secondary"
        style={{ width, height, fontSize: 10 }}
      >
        No photo
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own route with its own caching
    <img
      src={`/players/${player._id}/photo?v=${encodeURIComponent(player.photo.key)}`}
      alt={`${player.firstName} ${player.surname}`}
      width={width}
      height={height}
      className="object-cover object-top"
      style={{ width, height }}
    />
  );
}
