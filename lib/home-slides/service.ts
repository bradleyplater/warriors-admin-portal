import { randomBytes } from "node:crypto";
import {
  addHomeSlide,
  HomeSlideLimitReachedError,
  listHomeSlides,
  removeHomeSlide,
} from "../repositories";
import {
  HOME_SLIDE_KEY_PREFIX,
  HOME_SLIDE_LIMIT_ERROR,
  HomeSlideCaptionSchema,
  MAX_HOME_SLIDES,
} from "../schemas";
import { MAX_PHOTO_BYTES, processPhoto } from "../game-photos";
import { deleteObjectQuietly, putWebp } from "../photos";

export type HomeSlideErrors = Record<string, string[] | undefined>;

export type AddHomeSlideResult =
  { ok: true; key: string } | { ok: false; errors: HomeSlideErrors };

// A fresh key per upload, as for game photos: objects are never
// overwritten, so the CDN never needs invalidating.
export function buildHomeSlideKey(now: Date = new Date()): string {
  return `${HOME_SLIDE_KEY_PREFIX}${now.getTime()}-${randomBytes(3).toString("hex")}.webp`;
}

// Everything is checked before anything is stored, and the photo is stored
// before the slide that points at it (manage-home-carousel design D4). The
// banner is at most 560 CSS px tall, so the game-photo box covers it at 2×.
export async function addHomeSlideWithPhoto(input: {
  caption: unknown;
  visible: boolean;
  photo: Blob | undefined;
}): Promise<AddHomeSlideResult> {
  const errors: HomeSlideErrors = {};
  const caption = HomeSlideCaptionSchema.safeParse(input.caption);
  if (!caption.success) {
    errors.caption = caption.error.issues.map((issue) => issue.message);
  }
  const { photo } = input;
  if (!photo) {
    errors.photo = ["Choose a photo to upload"];
  } else if (photo.size > MAX_PHOTO_BYTES) {
    errors.photo = ["Photo must be 25 MB or smaller"];
  }
  if (!caption.success || !photo || errors.photo) {
    return { ok: false, errors };
  }

  // Saves processing a photo only for the add to refuse it. The atomic add
  // below is still what enforces the limit.
  if ((await listHomeSlides()).length >= MAX_HOME_SLIDES) {
    return { ok: false, errors: { form: [HOME_SLIDE_LIMIT_ERROR] } };
  }

  const processed = await processPhoto(new Uint8Array(await photo.arrayBuffer()));
  if (!processed.ok) {
    return { ok: false, errors: { photo: [processed.error] } };
  }

  const key = buildHomeSlideKey();
  await putWebp(key, processed.body);
  try {
    await addHomeSlide({ key, caption: caption.data, visible: input.visible });
  } catch (error) {
    await deleteHomeSlidePhotoQuietly(key);
    if (error instanceof HomeSlideLimitReachedError) {
      return { ok: false, errors: { form: [error.message] } };
    }
    throw error;
  }
  return { ok: true, key };
}

function deleteHomeSlidePhotoQuietly(key: string): Promise<void> {
  return deleteObjectQuietly(key, "home slide photo");
}

// The slide goes first, then its photo (best-effort), so a failed S3 delete
// can only ever leave a harmless orphan.
export async function deleteHomeSlideWithPhoto(key: string): Promise<void> {
  await removeHomeSlide(key);
  await deleteHomeSlidePhotoQuietly(key);
}
