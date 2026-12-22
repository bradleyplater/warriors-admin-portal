import {
  deleteObjectQuietly,
  processPhotoToBox,
  putWebp,
  readObject,
  type ProcessPhotoResult,
} from "./photos";

// The website's player slot is at most 220×275 CSS px, cropped from the
// photo with object-fit: cover. Fitting inside a square box keeps the whole
// photo (no crop baked in) while leaving even a landscape photo ~800px on
// its short side — plenty for 2× screens after the crop (add-player-photos
// design D2).
export const PLAYER_PHOTO_BOX = { width: 1200, height: 1200 } as const;

export function processPlayerPhoto(
  input: Uint8Array,
): Promise<ProcessPhotoResult> {
  return processPhotoToBox(input, PLAYER_PHOTO_BOX);
}

// A fresh key per upload, as for opponent logos: replacing a photo never
// overwrites an object the CDN may have cached.
export function buildPlayerPhotoKey(
  playerId: string,
  now: Date = new Date(),
): string {
  return `players/${playerId}/photo-${now.getTime()}.webp`;
}

export async function uploadPlayerPhoto(
  playerId: string,
  body: Uint8Array,
): Promise<{ key: string }> {
  const key = buildPlayerPhotoKey(playerId);
  await putWebp(key, body);
  return { key };
}

export function deletePlayerPhotoQuietly(key: string): Promise<void> {
  return deleteObjectQuietly(key, "player photo");
}

export function readPlayerPhoto(key: string): Promise<Uint8Array> {
  return readObject(key, "Player photo");
}
