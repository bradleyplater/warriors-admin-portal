import { z } from "zod";
import { PositionSchema } from "./enums";

// Base "this is a genuinely numeric integer" check, shared by the field
// below and by ShirtNumberSchema's stricter range — so a non-numeric value
// (e.g. Number("abc") => NaN) gets the same friendly message regardless of
// whether the 1-99 range check ever runs.
const IntegerSchema = z
  .number({ error: "Number must be between 1 and 99" })
  .int("Number must be between 1 and 99");

// Exported separately from PlayerShape so a single value can be validated
// against the 1-99 range in isolation, without needing a whole Player
// document — whether a number is *required at all* is a document-level rule
// (see the refine below), not something this field schema alone can decide.
export const ShirtNumberSchema = IntegerSchema.min(
  1,
  "Number must be between 1 and 99",
).max(99, "Number must be between 1 and 99");

// Bare S3 object key, not a URL — keeps stored documents portable across
// environments with different S3 hosts/buckets (local emulator vs prod).
// The field only checks the general shape; PlayerSchema also checks that
// the key sits under the player's own prefix (a key under another player's
// prefix would publish their photo).
const PLAYER_PHOTO_KEY = /^players\/([^/]+)\/[A-Za-z0-9-]+\.webp$/;

export const PlayerPhotoSchema = z.object({
  key: z
    .string()
    .regex(PLAYER_PHOTO_KEY, "Photo key must be a .webp file under players/<playerId>/"),
});
export type PlayerPhoto = z.infer<typeof PlayerPhotoSchema>;

const PlayerShape = z.object({
  _id: z.string(), // "PLR######"
  firstName: z.string().min(1),
  surname: z.string().min(1),
  // Always 1-99 when present, for every player. Presence is required only
  // for ACTIVE players, by the requireNumberWhenActive refine below — an
  // inactive player may have no number at all. Uniqueness among active
  // players is separately enforced by the DB's unique partial index on
  // { number: 1 } where active: true (KAN-14) — it needs every other active
  // player's document, not just this one.
  number: ShirtNumberSchema.optional(),
  positions: z
    .array(PositionSchema)
    .min(1, "At least one position is required"),
  active: z.boolean(),
  nickname: z.string().min(1).optional(),
  // Uploaded and processed by the portal (add-player-photos). Replaced the
  // old free-text imagePath, which nothing uploaded to or published.
  photo: PlayerPhotoSchema.optional(),
  // Leaves the player out of the most goals/assists/points awards (the
  // coach). Their stats still count everywhere else. Missing means
  // eligible; cleared flags are unset rather than stored as false.
  excludeFromStatAwards: z.boolean().optional(),
  teamId: z.string(), // "TM######"
  createdAt: z.date(),
  updatedAt: z.date(),
});

// Requires a number for active players. The 1-99 range itself is already
// enforced by the field (ShirtNumberSchema), so this only checks presence.
function requireNumberWhenActive<
  Schema extends z.ZodType<{ active: boolean; number?: number }>,
>(schema: Schema) {
  return schema.superRefine((data, ctx) => {
    if (data.active && data.number === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Number must be between 1 and 99",
        path: ["number"],
      });
    }
  });
}

function requireOwnPhotoKey(
  player: { _id: string; photo?: PlayerPhoto },
  ctx: z.RefinementCtx,
) {
  if (!player.photo) return;
  const owner = PLAYER_PHOTO_KEY.exec(player.photo.key)?.[1];
  if (owner !== undefined && owner !== player._id) {
    ctx.addIssue({
      code: "custom",
      message: `Photo key must be under players/${player._id}/`,
      path: ["photo", "key"],
    });
  }
}

export const PlayerSchema =
  requireNumberWhenActive(PlayerShape).superRefine(requireOwnPhotoKey);
export type Player = z.infer<typeof PlayerShape>;

const PlayerCreateInputShape = PlayerShape.omit({
  _id: true,
  createdAt: true,
  updatedAt: true,
});
export const PlayerCreateInputSchema = requireNumberWhenActive(
  PlayerCreateInputShape,
);
export type PlayerCreateInput = z.infer<typeof PlayerCreateInputShape>;
