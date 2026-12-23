import type { z } from "zod";
import {
  HistoryEventInputSchema,
  HistoryIntroTextSchema,
  HistorySeasonDetailsSchema,
  type HistoryEventInput,
  type HistoryIntroText,
  type HistorySeasonDetails,
} from "../schemas";

export type HistoryFormErrors = Record<string, string[] | undefined>;
export type ParsedHistoryForm<T> =
  { ok: true; input: T } | { ok: false; errors: HistoryFormErrors };

// A blank field is a missing one: optional fields are left out, required
// ones get their own "is required" message.
function text(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function result<T>(
  parsed: z.ZodSafeParseResult<T>,
  extra: HistoryFormErrors = {},
): ParsedHistoryForm<T> {
  if (parsed.success && Object.keys(extra).length === 0) {
    return { ok: true, input: parsed.data };
  }
  const errors: Record<string, string[]> = {};
  for (const issue of parsed.error?.issues ?? []) {
    const messages = (errors[String(issue.path[0] ?? "form")] ??= []);
    if (!messages.includes(issue.message)) messages.push(issue.message);
  }
  return { ok: false, errors: { ...errors, ...extra } };
}

export function parseHistoryIntroForm(
  formData: FormData,
): ParsedHistoryForm<HistoryIntroText> {
  return result(
    HistoryIntroTextSchema.safeParse({
      heading: text(formData, "heading"),
      text: text(formData, "text"),
    }),
  );
}

// The caller passes the ids of players that exist, since checking needs the
// database.
export function parseHistorySeasonForm(
  formData: FormData,
  knownPlayerIds: ReadonlySet<string>,
): ParsedHistoryForm<HistorySeasonDetails> {
  const captainId = text(formData, "captainId");
  const alternateIds = formData
    .getAll("alternateIds")
    .filter((id): id is string => typeof id === "string" && id !== "");

  const unknown: HistoryFormErrors = {};
  if (captainId !== undefined && !knownPlayerIds.has(captainId)) {
    unknown.captainId = ["Choose a player from the list"];
  }
  if (alternateIds.some((id) => !knownPlayerIds.has(id))) {
    unknown.alternateIds = ["Choose players from the list"];
  }

  return result(
    HistorySeasonDetailsSchema.safeParse({
      visible: formData.get("visible") === "on",
      headline: text(formData, "headline"),
      captainId,
      alternateIds,
      coach: text(formData, "coach"),
      assistantCoach: text(formData, "assistantCoach"),
      manager: text(formData, "manager"),
    }),
    unknown,
  );
}

// Only the chosen kind's fields count, so a date typed before switching to
// "About a game" is ignored rather than refused.
export function parseHistoryEventForm(
  formData: FormData,
  allowedGameIds: ReadonlySet<string>,
): ParsedHistoryForm<HistoryEventInput> {
  const about = formData.get("kind") === "game";
  const gameId = text(formData, "gameId");
  const common = {
    title: text(formData, "title"),
    text: text(formData, "text"),
    featured: formData.get("featured") === "on",
  };

  if (about) {
    const chosen = gameId !== undefined && allowedGameIds.has(gameId);
    return result(
      // The placeholder keeps a missing game from also being reported as a
      // missing date.
      HistoryEventInputSchema.safeParse({
        ...common,
        gameId: gameId ?? "none",
      }),
      chosen ? {} : { gameId: ["Choose one of this season's games"] },
    );
  }
  return result(
    HistoryEventInputSchema.safeParse({
      ...common,
      date: text(formData, "date"),
      dateLabel: text(formData, "dateLabel"),
    }),
  );
}
