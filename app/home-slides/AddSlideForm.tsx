"use client";

import { useActionState } from "react";
import { MAX_HOME_SLIDE_CAPTION_LENGTH } from "@/lib/schemas";
import { Button, Choice, FormErrorSummary, TextField } from "@/app/_ui";
import { addHomeSlideAction } from "./actions";
import { initialHomeSlideFormState } from "./form-state";

export function AddSlideForm() {
  const [state, formAction, pending] = useActionState(
    addHomeSlideAction,
    initialHomeSlideFormState,
  );

  return (
    <form action={formAction} className="flex max-w-measure flex-col gap-4">
      <FormErrorSummary errors={state.errors} />
      <TextField
        id="photo"
        name="photo"
        type="file"
        label="Photo"
        accept="image/jpeg,image/png,image/webp"
        hint="JPEG, PNG or WebP, up to 25 MB. iPhone photos must be JPEG, not HEIC. The whole photo is shown, never cropped, and location data is removed."
        errors={state.errors.photo}
      />
      <TextField
        id="caption"
        name="caption"
        label="Caption"
        defaultValue={state.caption}
        maxLength={MAX_HOME_SLIDE_CAPTION_LENGTH}
        hint="Shown under the photo, and read out by screen readers."
        errors={state.errors.caption}
      />
      <Choice
        type="checkbox"
        name="visible"
        defaultChecked={state.visible ?? true}
      >
        Show on website
      </Choice>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add slide"}
        </Button>
        {state.saved && !pending && (
          <span role="status" className="t-label text-fg-secondary">
            Slide added
          </span>
        )}
      </div>
    </form>
  );
}
