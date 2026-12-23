"use client";

import {
  HISTORY_KEY_PREFIX,
  HISTORY_LIMITS,
  type HistoryPhotoOwner,
  type HistorySeasonPhoto,
} from "@/lib/schemas";
import { Card, FormErrorSummary, TextField } from "@/app/_ui";
import { removeHistoryPhotoAction, saveHistoryPhotoAction } from "./actions";
import { ConfirmButton } from "./ConfirmButton";
import { SaveRow } from "./SaveRow";
import { useHistoryForm } from "./useHistoryForm";

// The intro's main photo, or a season's. Saving without choosing a file
// keeps the current photo and just updates its text.
export function PhotoCard({
  owner,
  photo,
  hint,
}: {
  owner: HistoryPhotoOwner;
  photo?: HistorySeasonPhoto;
  hint: string;
}) {
  const { state, onSubmit, pending } = useHistoryForm(
    saveHistoryPhotoAction.bind(null, owner),
  );
  return (
    <Card className="flex flex-col gap-5">
      {photo && (
        <div className="flex flex-wrap items-end gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own read-through route; it's already processed WebP */}
          <img
            src={`/history/photos/${photo.key.slice(HISTORY_KEY_PREFIX.length)}`}
            alt={photo.alt}
            className="block max-h-64 max-w-full bg-sunken object-contain"
            data-testid="history-photo"
          />
          <ConfirmButton
            action={removeHistoryPhotoAction.bind(null, owner)}
            question="Delete this photo? This can't be undone."
          >
            Delete photo
          </ConfirmButton>
        </div>
      )}
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormErrorSummary errors={state.errors} />
        <TextField
          // Emptied once a new photo has been stored.
          key={photo?.key ?? "none"}
          id="photo"
          name="photo"
          type="file"
          label={photo ? "Replace photo (optional)" : "Photo"}
          accept="image/jpeg,image/png,image/webp"
          hint={`JPEG, PNG or WebP, up to 25 MB. ${hint} The website shows it in black and white. Location data is removed.`}
          errors={state.errors.photo}
        />
        <TextField
          id="alt"
          name="alt"
          label="Description"
          defaultValue={photo?.alt}
          maxLength={HISTORY_LIMITS.alt}
          hint="What's in the photo, read out by screen readers. Not shown on the page."
          errors={state.errors.alt}
        />
        {owner !== "intro" && (
          <TextField
            id="caption"
            name="caption"
            label="Caption (optional)"
            defaultValue={photo?.caption}
            maxLength={HISTORY_LIMITS.caption}
            hint="Shown under the photo, e.g. a credit to the photographer."
            errors={state.errors.caption}
          />
        )}
        <SaveRow
          label={photo ? "Save photo" : "Add photo"}
          pending={pending}
          saved={state.saved}
        />
      </form>
    </Card>
  );
}
