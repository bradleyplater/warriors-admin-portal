import { randomBytes } from "node:crypto";
import {
  deleteObjectQuietly,
  processPhotoToBox,
  putWebp,
  readObject,
  type ProcessPhotoResult,
} from "./photos";

export { MAX_PHOTOS_PER_GAME } from "./schemas";
export {
  MAX_PHOTO_BYTES,
  PHOTO_FORMAT_ERROR,
  PHOTO_MAX_INPUT_PIXELS,
  PHOTO_WEBP_QUALITY,
  type ProcessPhotoResult,
} from "./photos";

// The website's carousel slot is at most 1120×630 CSS px; this box covers it
// at 2× DPR with a little headroom. Fitting inside a 16:9 box (rather than
// capping the long edge) gives portrait photos exactly the slot's height
// (add-game-photos design D2). Tune these after seeing real photos.
export const PHOTO_MAX_WIDTH = 2400;
export const PHOTO_MAX_HEIGHT = 1350;

export function processPhoto(input: Uint8Array): Promise<ProcessPhotoResult> {
  return processPhotoToBox(input, { width: PHOTO_MAX_WIDTH, height: PHOTO_MAX_HEIGHT });
}

// A fresh key per upload, like opponent logos (design D4): objects are never
// overwritten, so the CDN never needs invalidating. The random suffix stops
// two photos processed in the same millisecond from colliding.
export function buildPhotoKey(gameId: string, now: Date = new Date()): string {
  return `games/${gameId}/photos/${now.getTime()}-${randomBytes(3).toString("hex")}.webp`;
}

export function uploadPhoto(key: string, body: Uint8Array): Promise<void> {
  return putWebp(key, body);
}

export function deletePhotoQuietly(key: string): Promise<void> {
  return deleteObjectQuietly(key, "game photo");
}

export function readPhoto(key: string): Promise<Uint8Array> {
  return readObject(key, "Game photo");
}
