import { getDb } from "../mongodb";
import {
  HISTORY_EVENT_LIMIT_ERROR,
  HISTORY_ID,
  HISTORY_LIMITS,
  HistorySchema,
  type History,
  type HistoryEvent,
  type HistoryEventInput,
  type HistoryIntroText,
  type HistoryPhoto,
  type HistoryPhotoOwner,
  type HistorySeason,
  type HistorySeasonDetails,
  type HistorySeasonPhoto,
  type HistoryTimeline,
} from "../schemas";
import { stampCreate, stampUpdate } from "./internal/audit";
import { COLLECTION_NAMES } from "./internal/collections";
import { NotFoundError } from "./internal/errors";
import {
  generateEmbeddedId,
  isDuplicateKeyErrorForField,
} from "./internal/ids";

export class HistoryEventLimitReachedError extends Error {
  constructor() {
    super(HISTORY_EVENT_LIMIT_ERROR);
    this.name = "HistoryEventLimitReachedError";
  }
}

export class DuplicateHistorySeasonError extends Error {
  constructor(seasonId: string) {
    super(`Season "${seasonId}" is already on the timeline`);
    this.name = "DuplicateHistorySeasonError";
  }
}

async function collection() {
  const db = await getDb();
  return db.collection<History>(COLLECTION_NAMES.history);
}

// Empty until the first save, which is what creates the document.
export async function getHistory(): Promise<HistoryTimeline> {
  const col = await collection();
  const doc = await col.findOne({ _id: HISTORY_ID });
  if (!doc) {
    return { intro: {}, seasons: [] };
  }
  const { intro, seasons } = HistorySchema.parse(doc);
  return { intro, seasons };
}

export async function getHistorySeason(
  seasonId: string,
): Promise<HistorySeason | null> {
  const { seasons } = await getHistory();
  return seasons.find((season) => season.seasonId === seasonId) ?? null;
}

// Drops keys set to undefined: the driver would store them as null, which
// the schema's optional fields reject on the next read (as in games.ts).
function defined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

const MAX_ATTEMPTS = 5;

// Every edit goes through here: read the document, change a copy, validate
// the whole result, and write it only if nobody else has written since
// (design D4). The filter compares the content itself, because two saves in
// the same millisecond would share an updatedAt.
async function modify(
  change: (history: HistoryTimeline) => HistoryTimeline,
): Promise<HistoryTimeline> {
  const col = await collection();
  try {
    await col.updateOne(
      { _id: HISTORY_ID },
      { $setOnInsert: { intro: {}, seasons: [], ...stampCreate() } },
      { upsert: true },
    );
  } catch (error) {
    // Two first saves at once: the other one created the document.
    if (!isDuplicateKeyErrorForField(error, "_id")) throw error;
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const existing = await col.findOne({ _id: HISTORY_ID });
    if (!existing) continue;
    const { intro, seasons } = change(HistorySchema.parse(existing));
    const validated = HistorySchema.parse({
      ...existing,
      intro,
      seasons,
      ...stampUpdate(),
    });
    const result = await col.replaceOne(
      {
        _id: HISTORY_ID,
        intro: existing.intro,
        seasons: existing.seasons,
      },
      validated,
    );
    if (result.matchedCount === 1) {
      return { intro: validated.intro, seasons: validated.seasons };
    }
  }
  throw new Error("The history changed while updating; try again");
}

function changeSeason(
  seasonId: string,
  change: (season: HistorySeason) => HistorySeason,
): Promise<HistoryTimeline> {
  return modify((history) => {
    if (!history.seasons.some((season) => season.seasonId === seasonId)) {
      throw new NotFoundError("history season", seasonId);
    }
    return {
      ...history,
      seasons: history.seasons.map((season) =>
        season.seasonId === seasonId ? defined(change(season)) : season,
      ),
    };
  });
}

export async function updateHistoryIntro(
  input: HistoryIntroText,
): Promise<void> {
  await modify((history) => ({
    ...history,
    intro: defined({
      heading: input.heading,
      text: input.text,
      photo: history.intro.photo,
    }),
  }));
}

// Starts hidden, so a half-written season can't be published by accident.
export async function addHistorySeason(seasonId: string): Promise<void> {
  await modify((history) => {
    if (history.seasons.some((season) => season.seasonId === seasonId)) {
      throw new DuplicateHistorySeasonError(seasonId);
    }
    return {
      ...history,
      seasons: [
        ...history.seasons,
        { seasonId, visible: false, alternateIds: [], events: [] },
      ],
    };
  });
}

export async function updateHistorySeason(
  seasonId: string,
  input: HistorySeasonDetails,
): Promise<void> {
  await changeSeason(seasonId, ({ photo, events }) => ({
    seasonId,
    visible: input.visible,
    headline: input.headline,
    captainId: input.captainId,
    alternateIds: input.alternateIds,
    coach: input.coach,
    assistantCoach: input.assistantCoach,
    manager: input.manager,
    photo,
    events,
  }));
}

export async function addHistoryEvent(
  seasonId: string,
  input: HistoryEventInput,
): Promise<string> {
  let id = "";
  await modify((history) => {
    // Unique across the whole timeline, not just its season.
    id = generateEmbeddedId(
      "HEV",
      history.seasons.flatMap((season) => season.events.map((e) => e._id)),
    );
    let found = false;
    const seasons = history.seasons.map((season) => {
      if (season.seasonId !== seasonId) return season;
      found = true;
      if (season.events.length >= HISTORY_LIMITS.events) {
        throw new HistoryEventLimitReachedError();
      }
      return {
        ...season,
        events: [...season.events, defined({ ...input, _id: id })],
      };
    });
    if (!found) throw new NotFoundError("history season", seasonId);
    return { ...history, seasons };
  });
  return id;
}

function requireEvent(season: HistorySeason, eventId: string): HistoryEvent {
  const event = season.events.find((candidate) => candidate._id === eventId);
  if (!event) throw new NotFoundError("history event", eventId);
  return event;
}

// Replaces the event's details, keeping its id.
export async function updateHistoryEvent(
  seasonId: string,
  eventId: string,
  input: HistoryEventInput,
): Promise<void> {
  await changeSeason(seasonId, (season) => {
    requireEvent(season, eventId);
    return {
      ...season,
      events: season.events.map((event) =>
        event._id === eventId ? defined({ ...input, _id: eventId }) : event,
      ),
    };
  });
}

export async function removeHistoryEvent(
  seasonId: string,
  eventId: string,
): Promise<void> {
  await changeSeason(seasonId, (season) => {
    requireEvent(season, eventId);
    return {
      ...season,
      events: season.events.filter((event) => event._id !== eventId),
    };
  });
}

// Swaps in what `change` returns (undefined removes the photo) and returns
// the photo it replaced, read in the same step, so the caller knows exactly
// which S3 object is no longer used.
export async function changeHistoryPhoto(
  owner: HistoryPhotoOwner,
  change: (
    current: HistorySeasonPhoto | undefined,
  ) => HistorySeasonPhoto | undefined,
): Promise<HistoryPhoto | undefined> {
  let previous: HistoryPhoto | undefined;
  const swap = (current: HistorySeasonPhoto | undefined) => {
    previous = current;
    const next = change(current);
    return next && defined(next);
  };
  if (owner === "intro") {
    await modify((history) => ({
      ...history,
      intro: defined({ ...history.intro, photo: swap(history.intro.photo) }),
    }));
  } else {
    await changeSeason(owner.seasonId, (season) => ({
      ...season,
      photo: swap(season.photo),
    }));
  }
  return previous;
}

// The unpublished-changes indicator's per-collection freshness check.
export async function getHistoryLatestUpdatedAt(): Promise<Date | null> {
  const col = await collection();
  const doc = await col.findOne({ _id: HISTORY_ID });
  return doc?.updatedAt ?? null;
}
