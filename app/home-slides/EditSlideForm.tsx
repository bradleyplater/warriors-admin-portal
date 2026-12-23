"use client";

import { useActionState } from "react";
import { MAX_HOME_SLIDE_CAPTION_LENGTH, type HomeSlide } from "@/lib/schemas";
import { Button, Choice, TextField } from "@/app/_ui";
import { updateHomeSlideAction } from "./actions";
import { initialHomeSlideFormState } from "./form-state";

export function EditSlideForm({
  slide,
  position,
}: {
  slide: HomeSlide;
  position: number;
}) {
  const [state, formAction, pending] = useActionState(
    updateHomeSlideAction.bind(null, slide.key),
    initialHomeSlideFormState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <TextField
        id={`slide-${position}-caption`}
        name="caption"
        label="Caption"
        defaultValue={state.caption ?? slide.caption}
        maxLength={MAX_HOME_SLIDE_CAPTION_LENGTH}
        errors={state.errors.caption}
      />
      <Choice
        type="checkbox"
        name="visible"
        // Remounted when the stored value changes: React resets the form
        // after an action to the checkbox's original default otherwise.
        key={String(state.visible ?? slide.visible)}
        defaultChecked={state.visible ?? slide.visible}
      >
        Show on website
      </Choice>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
          <span className="sr-only"> slide {position}</span>
        </Button>
        {state.saved && !pending && (
          <span role="status" className="t-label text-fg-secondary">
            Saved
          </span>
        )}
      </div>
    </form>
  );
}
