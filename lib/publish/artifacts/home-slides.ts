import type { HomeSlide } from "../../schemas";

export interface HomeSlideArtifact {
  key: string;
  caption: string;
}

// home-slides.json: the website's home page carousel, in display order.
// Hidden slides are left out entirely, so their captions aren't public.
export function generateHomeSlidesArtifact(slides: HomeSlide[]): HomeSlideArtifact[] {
  return slides
    .filter((slide) => slide.visible)
    .map(({ key, caption }) => ({ key, caption }));
}
