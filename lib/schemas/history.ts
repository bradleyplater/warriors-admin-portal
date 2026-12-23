import { z } from "zod";
import { RealDateStringSchema } from "./upcoming-game";

// There is exactly one timeline (add-history-timeline design D1).
export const HISTORY_ID = "HISTORY";
export const HISTORY_KEY_PREFIX = "history/";

export const HISTORY_LIMITS = {
  heading: 80,
  introText: 400,
  headline: 60,
  staffName: 80,
  alt: 250,
  caption: 250,
  eventTitle: 80,
  eventText: 300,
  dateLabel: 12,
  alternates: 3,
  events: 20,
} as const;

export const HISTORY_EVENT_LIMIT_ERROR = `A season can have at most ${HISTORY_LIMITS.events} events`;

function text(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(max, `Must be ${max} characters or fewer`);
}

function requiredText(name: string, max: number) {
  return z
    .string({ error: `${name} is required` })
    .trim()
    .min(1, `${name} is required`)
    .max(max, `Must be ${max} characters or fewer`);
}

// Every stored photo is processed WebP. Which part of the page the key
// belongs to is checked in checkHistory, since it needs the season's id.
export const HistoryPhotoSchema = z.object({
  key: z.string(),
  alt: requiredText("Description", HISTORY_LIMITS.alt),
});
export type HistoryPhoto = z.infer<typeof HistoryPhotoSchema>;

export const HistorySeasonPhotoSchema = HistoryPhotoSchema.extend({
  caption: text(HISTORY_LIMITS.caption).optional(),
});
export type HistorySeasonPhoto = z.infer<typeof HistorySeasonPhotoSchema>;

const HistoryEventShape = z.object({
  _id: z.string().regex(/^HEV\d{6}$/), // "HEV######"
  title: requiredText("Title", HISTORY_LIMITS.eventTitle),
  text: text(HISTORY_LIMITS.eventText).optional(),
  // A game event stores only the game's id: its date, opponent and score
  // are read from the game every time (design D3).
  gameId: z.string().min(1).optional(),
  // Anything else has a typed date, which also places it on the timeline.
  date: RealDateStringSchema.optional(),
  // Shown instead of the typed date, for events with no exact day.
  dateLabel: text(HISTORY_LIMITS.dateLabel).optional(),
  // Shown with a larger title.
  featured: z.boolean(),
});

type EventDateFields = { gameId?: string; date?: string; dateLabel?: string };

function checkEventDate(event: EventDateFields, ctx: z.RefinementCtx) {
  if (event.gameId !== undefined && event.date !== undefined) {
    ctx.addIssue({
      code: "custom",
      message: "An event about a game takes its date from the game",
      path: ["date"],
    });
  }
  if (event.gameId === undefined && event.date === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Date is required",
      path: ["date"],
    });
  }
  if (event.gameId !== undefined && event.dateLabel !== undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Only an event with a typed date can have a date label",
      path: ["dateLabel"],
    });
  }
}

export const HistoryEventSchema = HistoryEventShape.superRefine(checkEventDate);
export type HistoryEvent = z.infer<typeof HistoryEventShape>;

export const HistoryEventInputSchema = HistoryEventShape.omit({
  _id: true,
}).superRefine(checkEventDate);
export type HistoryEventInput = Omit<HistoryEvent, "_id">;

// What the season's details form edits. Its photo and events have their own
// forms, so saving one can never drop the other.
const HistorySeasonDetailsShape = z.object({
  // Hidden seasons stay in the portal but aren't published.
  visible: z.boolean(),
  headline: text(HISTORY_LIMITS.headline).optional(),
  // Player ids. Whether each exists needs the DB, so the server actions
  // check that.
  captainId: z.string().min(1).optional(),
  alternateIds: z.array(z.string().min(1)),
  coach: text(HISTORY_LIMITS.staffName).optional(),
  assistantCoach: text(HISTORY_LIMITS.staffName).optional(),
  manager: text(HISTORY_LIMITS.staffName).optional(),
});

function checkLeadership(
  season: { captainId?: string; alternateIds: string[] },
  ctx: z.RefinementCtx,
) {
  const { captainId, alternateIds } = season;
  const fail = (message: string) =>
    ctx.addIssue({ code: "custom", message, path: ["alternateIds"] });
  if (alternateIds.length > HISTORY_LIMITS.alternates) {
    fail(`A season can have at most ${HISTORY_LIMITS.alternates} alternates`);
  }
  if (new Set(alternateIds).size !== alternateIds.length) {
    fail("A player can only be listed once as an alternate");
  }
  if (captainId !== undefined && alternateIds.includes(captainId)) {
    fail("The captain can't also be an alternate");
  }
}

export const HistorySeasonDetailsSchema =
  HistorySeasonDetailsShape.superRefine(checkLeadership);
export type HistorySeasonDetails = z.infer<typeof HistorySeasonDetailsShape>;

export const HistorySeasonSchema = HistorySeasonDetailsShape.extend({
  seasonId: z
    .string()
    .regex(
      /^SSN\d{4}$/,
      'Season id must be "SSN" followed by 4 digits (e.g. "SSN2526")',
    ),
  photo: HistorySeasonPhotoSchema.optional(),
  // Stored in the order they were added; shown newest first by date.
  events: z
    .array(HistoryEventSchema)
    .max(HISTORY_LIMITS.events, HISTORY_EVENT_LIMIT_ERROR),
}).superRefine(checkLeadership);
export type HistorySeason = z.infer<typeof HistorySeasonSchema>;

export const HistoryIntroTextSchema = z.object({
  heading: text(HISTORY_LIMITS.heading).optional(),
  text: text(HISTORY_LIMITS.introText).optional(),
});
export type HistoryIntroText = z.infer<typeof HistoryIntroTextSchema>;

const HistoryIntroSchema = HistoryIntroTextSchema.extend({
  photo: HistoryPhotoSchema.optional(),
});
export type HistoryIntro = z.infer<typeof HistoryIntroSchema>;

// Photo keys live under the part of the page they belong to, so a photo
// can't be shared by accident and deleted from under the other user of it.
export function historyPhotoPrefix(owner: HistoryPhotoOwner): string {
  return `${HISTORY_KEY_PREFIX}${owner === "intro" ? "intro" : owner.seasonId}/`;
}
export type HistoryPhotoOwner = "intro" | { seasonId: string };

const PHOTO_NAME = /^[A-Za-z0-9-]+\.webp$/;

function checkPhotoKey(
  photo: HistoryPhoto | undefined,
  owner: HistoryPhotoOwner,
  path: (string | number)[],
  ctx: z.RefinementCtx,
) {
  const prefix = historyPhotoPrefix(owner);
  if (
    photo &&
    (!photo.key.startsWith(prefix) ||
      !PHOTO_NAME.test(photo.key.slice(prefix.length)))
  ) {
    ctx.addIssue({
      code: "custom",
      message: `Photo key must be a .webp file under ${prefix}`,
      path: [...path, "photo", "key"],
    });
  }
}

const HistoryShape = z.object({
  _id: z.literal(HISTORY_ID),
  intro: HistoryIntroSchema,
  seasons: z.array(HistorySeasonSchema),
  createdAt: z.date(),
  updatedAt: z.date(),
});

// Everything lives in one document so that deleting an event still bumps
// updatedAt and shows as an unpublished change (design D1).
export const HistorySchema = HistoryShape.superRefine((history, ctx) => {
  checkPhotoKey(history.intro.photo, "intro", ["intro"], ctx);
  const seasonIds = new Set<string>();
  const eventIds = new Set<string>();
  history.seasons.forEach((season, index) => {
    const path = ["seasons", index];
    checkPhotoKey(season.photo, season, path, ctx);
    if (seasonIds.has(season.seasonId)) {
      ctx.addIssue({
        code: "custom",
        message: "A season can only be on the timeline once",
        path: [...path, "seasonId"],
      });
    }
    seasonIds.add(season.seasonId);
    season.events.forEach((event, eventIndex) => {
      if (eventIds.has(event._id)) {
        ctx.addIssue({
          code: "custom",
          message: "Events cannot repeat the same id",
          path: [...path, "events", eventIndex, "_id"],
        });
      }
      eventIds.add(event._id);
    });
  });
});
export type History = z.infer<typeof HistoryShape>;
// The parts of the document everything but the repository works with.
export type HistoryTimeline = Pick<History, "intro" | "seasons">;
