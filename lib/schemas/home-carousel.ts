import { z } from "zod";

export const MAX_HOME_SLIDES = 12;
export const MAX_HOME_SLIDE_CAPTION_LENGTH = 120;
export const HOME_SLIDE_KEY_PREFIX = "home/slides/";
export const HOME_SLIDE_LIMIT_ERROR = `The carousel can have at most ${MAX_HOME_SLIDES} slides`;

// There is exactly one carousel (manage-home-carousel design D1).
export const HOME_CAROUSEL_ID = "HOME";

// The caption doubles as the photo's alt text on the website, so it's
// never optional.
export const HomeSlideCaptionSchema = z
  .string({ error: "Caption is required" })
  .trim()
  .min(1, "Caption is required")
  .max(
    MAX_HOME_SLIDE_CAPTION_LENGTH,
    `Must be ${MAX_HOME_SLIDE_CAPTION_LENGTH} characters or fewer`,
  );

export const HomeSlideSchema = z.object({
  // Every stored photo is processed WebP, so the key alone says what it is.
  key: z
    .string()
    .regex(
      /^home\/slides\/[A-Za-z0-9-]+\.webp$/,
      `Photo key must be a .webp file under ${HOME_SLIDE_KEY_PREFIX}`,
    ),
  caption: HomeSlideCaptionSchema,
  // Hidden slides stay in the portal but aren't published.
  visible: z.boolean(),
});
export type HomeSlide = z.infer<typeof HomeSlideSchema>;

// All the slides live in one document, in display order, so that deleting
// one still bumps updatedAt and shows as an unpublished change (design D1).
export const HomeCarouselSchema = z.object({
  _id: z.literal(HOME_CAROUSEL_ID),
  slides: z
    .array(HomeSlideSchema)
    .max(MAX_HOME_SLIDES, HOME_SLIDE_LIMIT_ERROR)
    .refine(
      (slides) => new Set(slides.map((slide) => slide.key)).size === slides.length,
      "Slides cannot repeat the same photo key",
    ),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type HomeCarousel = z.infer<typeof HomeCarouselSchema>;
