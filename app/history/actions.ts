"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addHistoryEvent,
  addHistorySeason,
  DuplicateHistorySeasonError,
  getHistorySeason,
  getSeason,
  HistoryEventLimitReachedError,
  listGames,
  listPlayers,
  removeHistoryEvent,
  updateHistoryEvent,
  updateHistoryIntro,
  updateHistorySeason,
} from "@/lib/repositories";
import type { HistoryPhotoOwner } from "@/lib/schemas";
import {
  parseHistoryEventForm,
  parseHistoryIntroForm,
  parseHistorySeasonForm,
} from "@/lib/history/forms";
import { removeHistoryPhoto, saveHistoryPhoto } from "@/lib/history/service";
import type { HistoryFormState } from "./form-state";

const SAVED: HistoryFormState = { errors: {}, saved: true };

function refused(errors: HistoryFormState["errors"]): HistoryFormState {
  return { errors, saved: false };
}

function revalidateHistory() {
  revalidatePath("/history", "layout");
}

export async function updateHistoryIntroAction(
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const parsed = parseHistoryIntroForm(formData);
  if (!parsed.ok) return refused(parsed.errors);
  await updateHistoryIntro(parsed.input);
  revalidateHistory();
  return SAVED;
}

export async function addHistorySeasonAction(
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const seasonId = formData.get("seasonId");
  if (typeof seasonId !== "string" || !(await getSeason(seasonId))) {
    return refused({ seasonId: ["Choose a season"] });
  }
  try {
    await addHistorySeason(seasonId);
  } catch (error) {
    if (error instanceof DuplicateHistorySeasonError) {
      return refused({ seasonId: ["That season is already on the timeline"] });
    }
    throw error;
  }
  revalidateHistory();
  redirect(`/history/${seasonId}`);
}

export async function updateHistorySeasonAction(
  seasonId: string,
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const players = await listPlayers();
  const parsed = parseHistorySeasonForm(
    formData,
    new Set(players.map((player) => player._id)),
  );
  if (!parsed.ok) return refused(parsed.errors);
  await updateHistorySeason(seasonId, parsed.input);
  revalidateHistory();
  return SAVED;
}

// The season's own games, plus the one the event already uses in case that
// game has since moved to another season.
async function allowedGameIds(
  seasonId: string,
  eventId?: string,
): Promise<Set<string>> {
  const [games, season] = await Promise.all([
    listGames(),
    getHistorySeason(seasonId),
  ]);
  const current = season?.events.find((event) => event._id === eventId)?.gameId;
  return new Set(
    games
      .filter((game) => game.seasonId === seasonId || game._id === current)
      .map((game) => game._id),
  );
}

export async function createHistoryEventAction(
  seasonId: string,
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const parsed = parseHistoryEventForm(
    formData,
    await allowedGameIds(seasonId),
  );
  if (!parsed.ok) return refused(parsed.errors);
  try {
    await addHistoryEvent(seasonId, parsed.input);
  } catch (error) {
    if (error instanceof HistoryEventLimitReachedError) {
      return refused({ form: [error.message] });
    }
    throw error;
  }
  revalidateHistory();
  redirect(`/history/${seasonId}`);
}

export async function updateHistoryEventAction(
  seasonId: string,
  eventId: string,
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const parsed = parseHistoryEventForm(
    formData,
    await allowedGameIds(seasonId, eventId),
  );
  if (!parsed.ok) return refused(parsed.errors);
  await updateHistoryEvent(seasonId, eventId, parsed.input);
  revalidateHistory();
  redirect(`/history/${seasonId}`);
}

export async function deleteHistoryEventAction(
  seasonId: string,
  eventId: string,
): Promise<void> {
  await removeHistoryEvent(seasonId, eventId);
  revalidateHistory();
}

export async function saveHistoryPhotoAction(
  owner: HistoryPhotoOwner,
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const photo = formData.get("photo");
  const result = await saveHistoryPhoto(owner, {
    // An empty file input submits a zero-byte file.
    photo: photo instanceof Blob && photo.size > 0 ? photo : undefined,
    alt: String(formData.get("alt") ?? ""),
    caption: String(formData.get("caption") ?? ""),
  });
  if (!result.ok) return refused(result.errors);
  revalidateHistory();
  return SAVED;
}

export async function removeHistoryPhotoAction(
  owner: HistoryPhotoOwner,
): Promise<void> {
  await removeHistoryPhoto(owner);
  revalidateHistory();
}
