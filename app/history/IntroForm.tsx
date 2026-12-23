"use client";

import { HISTORY_LIMITS, type HistoryIntro } from "@/lib/schemas";
import { FormErrorSummary, TextAreaField, TextField } from "@/app/_ui";
import { updateHistoryIntroAction } from "./actions";
import { SaveRow } from "./SaveRow";
import { useHistoryForm } from "./useHistoryForm";

export function IntroForm({ intro }: { intro: HistoryIntro }) {
  const { state, onSubmit, pending } = useHistoryForm(updateHistoryIntroAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormErrorSummary errors={state.errors} />
      <TextField
        id="heading"
        name="heading"
        label="Heading"
        defaultValue={intro.heading}
        maxLength={HISTORY_LIMITS.heading}
        hint="The large title, e.g. From 1 — 5 to 15 — 1."
        errors={state.errors.heading}
      />
      <TextAreaField
        id="text"
        name="text"
        label="Intro"
        rows={4}
        defaultValue={intro.text}
        maxLength={HISTORY_LIMITS.introText}
        hint="A sentence or two under the heading."
        errors={state.errors.text}
      />
      <SaveRow label="Save intro" pending={pending} saved={state.saved} />
    </form>
  );
}
