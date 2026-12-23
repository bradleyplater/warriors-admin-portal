import type { HistoryFormErrors } from "@/lib/history/forms";

export type HistoryFormState = { errors: HistoryFormErrors; saved: boolean };

export type HistoryFormAction = (
  state: HistoryFormState,
  formData: FormData,
) => Promise<HistoryFormState>;

export const initialHistoryFormState: HistoryFormState = {
  errors: {},
  saved: false,
};
