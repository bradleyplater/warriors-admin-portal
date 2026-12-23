"use client";

import { HISTORY_LIMITS, type HistorySeason, type Player } from "@/lib/schemas";
import {
  Choice,
  Fieldset,
  FieldErrors,
  FormErrorSummary,
  SelectField,
  TextField,
} from "@/app/_ui";
import { playerLabel } from "@/app/awards/players";
import { updateHistorySeasonAction } from "../actions";
import { SaveRow } from "../SaveRow";
import { useHistoryForm } from "../useHistoryForm";

type PickerPlayers = { active: Player[]; inactive: Player[] };

function PlayerOptions({ players }: { players: PickerPlayers }) {
  return (
    <>
      <option value="">None</option>
      <optgroup label="Current squad">
        {players.active.map((player) => (
          <option key={player._id} value={player._id}>
            {playerLabel(player)}
          </option>
        ))}
      </optgroup>
      {players.inactive.length > 0 && (
        <optgroup label="Former players">
          {players.inactive.map((player) => (
            <option key={player._id} value={player._id}>
              {playerLabel(player)}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

export function SeasonForm({
  season,
  players,
}: {
  season: HistorySeason;
  players: PickerPlayers;
}) {
  const { state, onSubmit, pending } = useHistoryForm(
    updateHistorySeasonAction.bind(null, season.seasonId),
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <FormErrorSummary errors={state.errors} />
      <Choice type="checkbox" name="visible" defaultChecked={season.visible}>
        Show on website
      </Choice>
      <TextField
        id="headline"
        name="headline"
        label="Headline"
        defaultValue={season.headline}
        maxLength={HISTORY_LIMITS.headline}
        hint="The season in a few words, e.g. Unbeaten in the Lamp Lighters."
        errors={state.errors.headline}
      />
      <Fieldset legend="Leadership">
        <p className="wr-field__hint m-0 mb-3">
          Anything left blank is left off the website.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="captainId"
            name="captainId"
            label="Captain"
            defaultValue={season.captainId ?? ""}
            errors={state.errors.captainId}
          >
            <PlayerOptions players={players} />
          </SelectField>
          {Array.from({ length: HISTORY_LIMITS.alternates }, (_, index) => (
            <SelectField
              key={index}
              id={`alternate-${index + 1}`}
              name="alternateIds"
              label={`Alternate ${index + 1}`}
              defaultValue={season.alternateIds[index] ?? ""}
              aria-invalid={state.errors.alternateIds ? true : undefined}
            >
              <PlayerOptions players={players} />
            </SelectField>
          ))}
          <div className="sm:col-span-2 empty:hidden">
            <FieldErrors messages={state.errors.alternateIds} />
          </div>
          <TextField
            id="coach"
            name="coach"
            label="Coach"
            defaultValue={season.coach}
            maxLength={HISTORY_LIMITS.staffName}
            errors={state.errors.coach}
          />
          <TextField
            id="assistantCoach"
            name="assistantCoach"
            label="Assistant coach"
            defaultValue={season.assistantCoach}
            maxLength={HISTORY_LIMITS.staffName}
            errors={state.errors.assistantCoach}
          />
          <TextField
            id="manager"
            name="manager"
            label="Manager"
            defaultValue={season.manager}
            maxLength={HISTORY_LIMITS.staffName}
            errors={state.errors.manager}
          />
        </div>
      </Fieldset>
      <SaveRow label="Save season" pending={pending} saved={state.saved} />
    </form>
  );
}
