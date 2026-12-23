"use client";

import { useState } from "react";
import { HISTORY_LIMITS, type HistoryEvent } from "@/lib/schemas";
import {
  Button,
  ButtonLink,
  Choice,
  Fieldset,
  FormActions,
  FormErrorSummary,
  SelectField,
  TextAreaField,
  TextField,
} from "@/app/_ui";
import type { HistoryFormAction } from "../../form-state";
import { useHistoryForm } from "../../useHistoryForm";

export type GameOption = { id: string; label: string };

export function EventForm({
  seasonId,
  event,
  games,
  action,
  submitLabel,
}: {
  seasonId: string;
  // Absent when adding a new event.
  event?: HistoryEvent;
  games: GameOption[];
  action: HistoryFormAction;
  submitLabel: string;
}) {
  const { state, onSubmit, pending } = useHistoryForm(action);
  const [kind, setKind] = useState<"game" | "other">(
    event
      ? event.gameId === undefined
        ? "other"
        : "game"
      : games.length > 0
        ? "game"
        : "other",
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-5">
      <FormErrorSummary errors={state.errors} />

      <Fieldset legend="What is it about?">
        <div className="flex flex-col gap-2">
          <Choice
            type="radio"
            name="kind"
            value="game"
            checked={kind === "game"}
            onChange={() => setKind("game")}
          >
            <span>
              <span className="wr-strong">A game</span>
              <span className="text-fg-secondary">
                {" "}
                — its date, opponent and score come from the game
              </span>
            </span>
          </Choice>
          <Choice
            type="radio"
            name="kind"
            value="other"
            checked={kind === "other"}
            onChange={() => setKind("other")}
          >
            <span>
              <span className="wr-strong">Something else</span>
              <span className="text-fg-secondary">
                {" "}
                — a title won, a tour, a change at the club
              </span>
            </span>
          </Choice>
        </div>
      </Fieldset>

      {/* Hidden rather than removed, so switching back keeps the choice. */}
      <div hidden={kind !== "game"}>
        <SelectField
          id="gameId"
          name="gameId"
          label="Game"
          defaultValue={event?.gameId ?? ""}
          hint={
            games.length === 0
              ? "This season has no games in the portal yet."
              : undefined
          }
          errors={state.errors.gameId}
        >
          <option value="" disabled>
            Choose a game
          </option>
          {games.map((game) => (
            <option key={game.id} value={game.id}>
              {game.label}
            </option>
          ))}
        </SelectField>
      </div>
      <div hidden={kind !== "other"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="date"
            name="date"
            type="date"
            label="Date"
            defaultValue={event?.date}
            hint="Places the event on the timeline."
            errors={state.errors.date}
          />
          <TextField
            id="dateLabel"
            name="dateLabel"
            label="Show instead (optional)"
            defaultValue={event?.dateLabel}
            maxLength={HISTORY_LIMITS.dateLabel}
            hint="If there's no exact day, e.g. 2025 or Season."
            errors={state.errors.dateLabel}
          />
        </div>
      </div>

      <TextField
        id="title"
        name="title"
        label="Title"
        defaultValue={event?.title}
        maxLength={HISTORY_LIMITS.eventTitle}
        errors={state.errors.title}
      />
      <TextAreaField
        id="text"
        name="text"
        label="Text (optional)"
        rows={3}
        defaultValue={event?.text}
        maxLength={HISTORY_LIMITS.eventText}
        hint={
          kind === "game"
            ? "The website adds the opponent and home or away in front, so there's no need to repeat them."
            : undefined
        }
        errors={state.errors.text}
      />
      <Choice
        type="checkbox"
        name="featured"
        defaultChecked={event?.featured ?? false}
      >
        Highlight with a larger title
      </Choice>

      <FormActions>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <ButtonLink href={`/history/${seasonId}`} variant="ghost" size="lg">
          Cancel
        </ButtonLink>
      </FormActions>
    </form>
  );
}
