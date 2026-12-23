"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { initialHistoryFormState, type HistoryFormAction } from "./form-state";

// useActionState, but submitted from onSubmit: React empties a form after
// its `action` runs, which would throw away everything typed when the save
// is refused.
export function useHistoryForm(action: HistoryFormAction) {
  const [state, dispatch, pending] = useActionState(
    action,
    initialHistoryFormState,
  );
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }
  return { state, onSubmit, pending };
}
