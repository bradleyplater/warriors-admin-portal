import { randomBytes } from "node:crypto";
import { changeHistoryPhoto, getHistory, NotFoundError } from "../repositories";
import {
  historyPhotoPrefix,
  HistorySeasonPhotoSchema,
  type HistoryPhotoOwner,
} from "../schemas";
import { MAX_PHOTO_BYTES, processPhoto } from "../game-photos";
import { deleteObjectQuietly, putWebp } from "../photos";

export type HistoryPhotoErrors = Record<string, string[] | undefined>;
export type SaveHistoryPhotoResult =
  { ok: true } | { ok: false; errors: HistoryPhotoErrors };

const PhotoTextSchema = HistorySeasonPhotoSchema.omit({ key: true });

// A fresh key per upload, as for game photos: objects are never
// overwritten, so the CDN never needs invalidating.
export function buildHistoryPhotoKey(
  owner: HistoryPhotoOwner,
  now: Date = new Date(),
): string {
  return `${historyPhotoPrefix(owner)}${now.getTime()}-${randomBytes(3).toString("hex")}.webp`;
}

function deleteQuietly(key: string): Promise<void> {
  return deleteObjectQuietly(key, "history photo");
}

// Adds or replaces the photo, or with no file just updates the current
// photo's text. Everything is checked before anything is stored; a new
// photo is stored, then recorded, and only then is the old one deleted, so
// the timeline never points at a missing file (design D4).
export async function saveHistoryPhoto(
  owner: HistoryPhotoOwner,
  input: { photo: Blob | undefined; alt: string; caption?: string },
): Promise<SaveHistoryPhotoResult> {
  const errors: HistoryPhotoErrors = {};
  const text = PhotoTextSchema.safeParse({
    alt: input.alt,
    caption: input.caption?.trim() ? input.caption : undefined,
  });
  if (!text.success) {
    for (const issue of text.error.issues) {
      (errors[String(issue.path[0])] ??= []).push(issue.message);
    }
  }

  const { intro, seasons } = await getHistory();
  const current =
    owner === "intro"
      ? intro
      : seasons.find((season) => season.seasonId === owner.seasonId);
  if (!current) {
    return {
      ok: false,
      errors: { form: ["This season isn't on the timeline"] },
    };
  }
  const { photo } = input;
  if (!photo && !current.photo) {
    errors.photo = ["Choose a photo to upload"];
  } else if (photo && photo.size > MAX_PHOTO_BYTES) {
    errors.photo = ["Photo must be 25 MB or smaller"];
  }
  if (!text.success || errors.photo) {
    return { ok: false, errors };
  }

  if (!photo) {
    try {
      await changeHistoryPhoto(owner, (existing) => {
        if (!existing) throw new NotFoundError("history photo", "current");
        return { ...text.data, key: existing.key };
      });
    } catch (error) {
      // Removed in another tab since the check above.
      if (error instanceof NotFoundError) {
        return { ok: false, errors: { photo: ["Choose a photo to upload"] } };
      }
      throw error;
    }
    return { ok: true };
  }

  const processed = await processPhoto(
    new Uint8Array(await photo.arrayBuffer()),
  );
  if (!processed.ok) {
    return { ok: false, errors: { photo: [processed.error] } };
  }

  const key = buildHistoryPhotoKey(owner);
  await putWebp(key, processed.body);
  let previous;
  try {
    previous = await changeHistoryPhoto(owner, () => ({ ...text.data, key }));
  } catch (error) {
    await deleteQuietly(key);
    throw error;
  }
  if (previous) {
    await deleteQuietly(previous.key);
  }
  return { ok: true };
}

// The document goes first, then the object (best-effort), so a failed S3
// delete can only ever leave a harmless orphan.
export async function removeHistoryPhoto(
  owner: HistoryPhotoOwner,
): Promise<void> {
  const previous = await changeHistoryPhoto(owner, () => undefined);
  if (previous) {
    await deleteQuietly(previous.key);
  }
}
