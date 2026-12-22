import { NoSuchKey } from "@aws-sdk/client-s3";
import { getPlayer } from "@/lib/repositories";
import { readPlayerPhoto } from "@/lib/player-photos";

// Read-through for photo previews inside the portal (see PlayerPhoto), like
// the opponent logo route. Only the key stored on the player is ever read,
// so this can't be used to fetch arbitrary bucket objects.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const player = await getPlayer(id);
  if (!player?.photo) {
    return new Response("Not found", { status: 404 });
  }

  let body: Uint8Array;
  try {
    body = await readPlayerPhoto(player.photo.key);
  } catch (error) {
    // e.g. seed data, whose photo keys point at no real object locally.
    if (error instanceof NoSuchKey) {
      return new Response("Not found", { status: 404 });
    }
    throw error;
  }
  return new Response(Buffer.from(body), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      // The page links here with ?v=<key>, which changes on every upload.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
