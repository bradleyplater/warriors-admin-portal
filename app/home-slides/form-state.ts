import type { HomeSlideErrors } from "@/lib/home-slides/service";

export type HomeSlideFormState = {
  errors: HomeSlideErrors;
  saved: boolean;
  // What was submitted, so a rejected add doesn't lose the typed caption.
  caption?: string;
  visible?: boolean;
};

export const initialHomeSlideFormState: HomeSlideFormState = {
  errors: {},
  saved: false,
};
