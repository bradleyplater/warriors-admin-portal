import type { z } from "zod";
import {
  createPlayer,
  deletePlayer,
  DuplicateShirtNumberError,
  getPlayer,
  NotFoundError,
  updatePlayer,
} from "../repositories";
import type { Player, PlayerCreateInput } from "../schemas";
import {
  deletePlayerPhotoQuietly,
  processPlayerPhoto,
  uploadPlayerPhoto,
} from "../player-photos";

export type PlayerFieldErrors = Record<string, string[] | undefined>;

export type PlayerResult =
  { ok: true; player: Player } | { ok: false; errors: PlayerFieldErrors };

// The form's fields, already checked against PlayerCreateInputSchema by
// app/players/form-parsing.ts.
export type ParsedPlayerInput = z.ZodSafeParseResult<PlayerCreateInput>;

// A file chosen in a form, or undefined when the file input was left empty.
// An empty input still submits a zero-byte File, so any zero-byte file
// counts as "no photo" (same rule as opponent logos).
export function photoFromFormData(
  value: FormDataEntryValue | null,
): Blob | undefined {
  if (!(value instanceof Blob) || value.size === 0) return undefined;
  return value;
}

// Checks the fields and processes the photo before anything is written, so
// an invalid file never creates or changes a player, and both kinds of
// error show at once (design D3).
async function validate(
  parsed: ParsedPlayerInput,
  photo: Blob | undefined,
): Promise<
  | { ok: true; input: PlayerCreateInput; body?: Uint8Array }
  | { ok: false; errors: PlayerFieldErrors }
> {
  const errors: PlayerFieldErrors = parsed.success
    ? {}
    : { ...parsed.error.flatten().fieldErrors };

  let body: Uint8Array | undefined;
  if (photo) {
    const processed = await processPlayerPhoto(
      new Uint8Array(await photo.arrayBuffer()),
    );
    if (processed.ok) {
      body = processed.body;
    } else {
      errors.photo = [processed.error];
    }
  }

  if (!parsed.success || errors.photo) {
    return { ok: false, errors };
  }
  return { ok: true, input: parsed.data, body };
}

function duplicateNumberErrors(
  error: DuplicateShirtNumberError,
): PlayerFieldErrors {
  return { number: [error.message] };
}

// The player is inserted before the photo is uploaded, so a duplicate shirt
// number never leaves an object in S3. If the upload (or recording it) then
// fails, the new player is removed so the admin can simply retry.
export async function createPlayerWithPhoto(
  parsed: ParsedPlayerInput,
  photo: Blob | undefined,
): Promise<PlayerResult> {
  const checked = await validate(parsed, photo);
  if (!checked.ok) return checked;

  let player: Player;
  try {
    player = await createPlayer(checked.input);
  } catch (error) {
    if (error instanceof DuplicateShirtNumberError) {
      return { ok: false, errors: duplicateNumberErrors(error) };
    }
    throw error;
  }

  if (!checked.body) {
    return { ok: true, player };
  }

  let uploadedKey: string | undefined;
  try {
    const uploaded = await uploadPlayerPhoto(player._id, checked.body);
    uploadedKey = uploaded.key;
    player = await updatePlayer(player._id, { photo: uploaded });
  } catch (error) {
    if (uploadedKey) await deletePlayerPhotoQuietly(uploadedKey);
    await deletePlayer(player._id).catch(() => undefined);
    throw error;
  }
  return { ok: true, player };
}

// A replacement goes to a fresh key. The old object is only deleted once the
// player points at the new one (or at nothing, when removing), so a failure
// part-way can orphan an object but never leave the player pointing at a
// missing file. A new file wins over the "Remove photo" tick.
export async function updatePlayerWithPhoto(
  id: string,
  parsed: ParsedPlayerInput,
  photo: Blob | undefined,
  removePhoto: boolean,
): Promise<PlayerResult> {
  const checked = await validate(parsed, photo);
  if (!checked.ok) return checked;

  const existing = await getPlayer(id);
  if (!existing) {
    throw new NotFoundError("player", id);
  }
  const oldKey = existing.photo?.key;

  if (!checked.body) {
    const unsetPhoto = removePhoto && oldKey !== undefined;
    let player: Player;
    try {
      player = await updatePlayer(id, checked.input, { unsetPhoto });
    } catch (error) {
      if (error instanceof DuplicateShirtNumberError) {
        return { ok: false, errors: duplicateNumberErrors(error) };
      }
      throw error;
    }
    if (unsetPhoto && oldKey) await deletePlayerPhotoQuietly(oldKey);
    return { ok: true, player };
  }

  const uploaded = await uploadPlayerPhoto(id, checked.body);
  let player: Player;
  try {
    player = await updatePlayer(id, { ...checked.input, photo: uploaded });
  } catch (error) {
    await deletePlayerPhotoQuietly(uploaded.key);
    if (error instanceof DuplicateShirtNumberError) {
      return { ok: false, errors: duplicateNumberErrors(error) };
    }
    throw error;
  }

  if (oldKey && oldKey !== uploaded.key) {
    await deletePlayerPhotoQuietly(oldKey);
  }
  return { ok: true, player };
}
