"use client";

import type { Season } from "@/lib/schemas";
import { Button, SelectField } from "@/app/_ui";
import { addHistorySeasonAction } from "./actions";
import { useHistoryForm } from "./useHistoryForm";

// Only offered seasons that aren't on the timeline yet.
export function AddSeasonForm({ seasons }: { seasons: Season[] }) {
  const { state, onSubmit, pending } = useHistoryForm(addHistorySeasonAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <SelectField
        id="seasonId"
        name="seasonId"
        label="Season"
        defaultValue={seasons[0]?._id}
        errors={state.errors.seasonId}
      >
        {seasons.map((season) => (
          <option key={season._id} value={season._id}>
            {season.name}
          </option>
        ))}
      </SelectField>
      <Button
        type="submit"
        disabled={pending}
        className="mb-[var(--wr-space-1)]"
      >
        {pending ? "Adding…" : "Add season"}
      </Button>
    </form>
  );
}
