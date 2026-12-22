import { MongoServerError } from "mongodb";
import { getDb } from "../mongodb";
import {
  PlayerSchema,
  PlayerCreateInputSchema,
  type Player,
  type PlayerCreateInput,
} from "../schemas";
import { stampCreate, stampUpdate } from "./internal/audit";
import { generateTopLevelId, isDuplicateKeyErrorForField } from "./internal/ids";
import { DuplicateShirtNumberError, NotFoundError } from "./internal/errors";
import { COLLECTION_NAMES } from "./internal/collections";

async function collection() {
  const db = await getDb();
  return db.collection<Player>(COLLECTION_NAMES.player);
}

// excludeFromStatAwards is stored only when true: a cleared flag is unset,
// never stored as false (lib/schemas/player.ts).
export async function createPlayer(input: PlayerCreateInput): Promise<Player> {
  const { excludeFromStatAwards, ...rest } =
    PlayerCreateInputSchema.parse(input);
  const data = excludeFromStatAwards
    ? { ...rest, excludeFromStatAwards }
    : rest;
  const col = await collection();

  const doc = await generateTopLevelId("PLR", async (id) => {
    const candidate: Player = { _id: id, ...data, ...stampCreate() };
    try {
      await col.insertOne(candidate);
    } catch (error) {
      if (
        isDuplicateKeyErrorForField(error, "number") &&
        candidate.number !== undefined
      ) {
        throw new DuplicateShirtNumberError(candidate.number);
      }
      throw error;
    }
    return candidate;
  });
  return PlayerSchema.parse(doc);
}

export async function getPlayer(id: string): Promise<Player | null> {
  const col = await collection();
  const doc = await col.findOne({ _id: id });
  return doc ? PlayerSchema.parse(doc) : null;
}

export async function listPlayers(): Promise<Player[]> {
  const col = await collection();
  const docs = await col.find().toArray();
  return docs.map((doc) => PlayerSchema.parse(doc));
}

// The unpublished-changes indicator's per-collection freshness check (see
// docs/02-architecture.md#the-publish-pipeline) — served by the
// { updatedAt: -1 } index in internal/indexes.ts.
export async function getPlayersLatestUpdatedAt(): Promise<Date | null> {
  const col = await collection();
  const [doc] = await col
    .find()
    .sort({ updatedAt: -1 })
    .limit(1)
    .toArray();
  return doc?.updatedAt ?? null;
}

export interface UpdatePlayerOptions {
  // Removes the player's photo (add-player-photos). The caller deletes the
  // S3 object once this has succeeded.
  unsetPhoto?: boolean;
}

export async function updatePlayer(
  id: string,
  input: Partial<PlayerCreateInput>,
  options: UpdatePlayerOptions = {},
): Promise<Player> {
  const col = await collection();
  // false unsets the flag rather than storing it, as on create.
  const { excludeFromStatAwards, ...fields } = input;
  const unset: Record<string, ""> = {};
  if (excludeFromStatAwards === false) unset.excludeFromStatAwards = "";
  if (options.unsetPhoto) unset.photo = "";
  const set = excludeFromStatAwards === false ? fields : input;
  const update = {
    $set: { ...set, ...stampUpdate() },
    ...(Object.keys(unset).length > 0 && { $unset: unset }),
  };
  let result;
  try {
    result = await col.findOneAndUpdate({ _id: id }, update, {
      returnDocument: "after",
    });
  } catch (error) {
    // The number causing the collision may not be in `input` at all — e.g.
    // reactivating a player (`{ active: true }`) collides on their existing,
    // unchanged `number`. Fall back to the error's own `keyValue` so that
    // case is still translated into the typed error instead of leaking a
    // raw MongoServerError.
    if (isDuplicateKeyErrorForField(error, "number") && error instanceof MongoServerError) {
      const number =
        input.number ?? (error.keyValue as { number?: number } | undefined)?.number;
      if (number !== undefined) {
        throw new DuplicateShirtNumberError(number);
      }
    }
    throw error;
  }
  if (!result) {
    throw new NotFoundError("player", id);
  }
  return PlayerSchema.parse(result);
}

export async function deletePlayer(id: string): Promise<void> {
  const col = await collection();
  const result = await col.deleteOne({ _id: id });
  if (result.deletedCount === 0) {
    throw new NotFoundError("player", id);
  }
}
