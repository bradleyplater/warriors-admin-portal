import { getDb } from "../mongodb";
import {
  HOME_CAROUSEL_ID,
  HOME_SLIDE_LIMIT_ERROR,
  HomeCarouselSchema,
  HomeSlideSchema,
  MAX_HOME_SLIDES,
  type HomeCarousel,
  type HomeSlide,
} from "../schemas";
import { stampCreate, stampUpdate } from "./internal/audit";
import { COLLECTION_NAMES } from "./internal/collections";
import { NotFoundError } from "./internal/errors";
import { isDuplicateKeyErrorForField } from "./internal/ids";

export class HomeSlideLimitReachedError extends Error {
  constructor() {
    super(HOME_SLIDE_LIMIT_ERROR);
    this.name = "HomeSlideLimitReachedError";
  }
}

async function collection() {
  const db = await getDb();
  return db.collection<HomeCarousel>(COLLECTION_NAMES.homeCarousel);
}

// In display order, hidden ones included. Empty until the first slide is
// added, which is what creates the document.
export async function listHomeSlides(): Promise<HomeSlide[]> {
  const col = await collection();
  const doc = await col.findOne({ _id: HOME_CAROUSEL_ID });
  return doc ? HomeCarouselSchema.parse(doc).slides : [];
}

// Appends a slide whose photo is already in S3. The limit is part of the
// update's filter, so concurrent adds can never go past it.
export async function addHomeSlide(slide: HomeSlide): Promise<HomeSlide[]> {
  const data = HomeSlideSchema.parse(slide);
  const col = await collection();
  try {
    await col.updateOne(
      { _id: HOME_CAROUSEL_ID },
      { $setOnInsert: { slides: [], ...stampCreate() } },
      { upsert: true },
    );
  } catch (error) {
    // Two first adds at once: the other one created the document.
    if (!isDuplicateKeyErrorForField(error, "_id")) throw error;
  }

  const updated = await col.findOneAndUpdate(
    {
      _id: HOME_CAROUSEL_ID,
      $expr: { $lt: [{ $size: "$slides" }, MAX_HOME_SLIDES] },
    },
    { $push: { slides: data }, $set: stampUpdate() },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw new HomeSlideLimitReachedError();
  }
  return HomeCarouselSchema.parse(updated).slides;
}

// Read-modify-write guarded by a filter on the slides as they were read, so
// a change from another tab is never overwritten — retried once. Slides are
// named by key, never position, so a stale page can't hit the wrong one.
// Same approach as rewritePhotos in games.ts.
async function rewriteSlides(
  key: string,
  change: (slides: HomeSlide[], index: number) => HomeSlide[],
): Promise<HomeSlide[]> {
  const col = await collection();
  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await col.findOne({ _id: HOME_CAROUSEL_ID });
    const slides = existing?.slides ?? [];
    const index = slides.findIndex((slide) => slide.key === key);
    if (!existing || index === -1) {
      throw new NotFoundError("home slide", key);
    }

    const validated = HomeCarouselSchema.parse({
      ...existing,
      slides: change(slides, index),
      ...stampUpdate(),
    });
    const result = await col.updateOne(
      { _id: HOME_CAROUSEL_ID, slides },
      { $set: { slides: validated.slides, updatedAt: validated.updatedAt } },
    );
    if (result.matchedCount === 1) {
      return validated.slides;
    }
  }
  throw new Error("The home slides changed while updating; try again");
}

export async function updateHomeSlide(
  key: string,
  input: Pick<HomeSlide, "caption" | "visible">,
): Promise<HomeSlide[]> {
  return rewriteSlides(key, (slides, index) =>
    slides.map((slide, i) =>
      i === index
        ? { key: slide.key, caption: input.caption, visible: input.visible }
        : slide,
    ),
  );
}

// Moving the first slide earlier or the last later leaves the order as it is.
export async function moveHomeSlide(
  key: string,
  direction: "earlier" | "later",
): Promise<HomeSlide[]> {
  return rewriteSlides(key, (slides, index) => {
    const target = direction === "earlier" ? index - 1 : index + 1;
    if (target < 0 || target >= slides.length) {
      return slides;
    }
    const reordered = [...slides];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    return reordered;
  });
}

export async function removeHomeSlide(key: string): Promise<HomeSlide[]> {
  return rewriteSlides(key, (slides, index) =>
    slides.filter((_, i) => i !== index),
  );
}

// The unpublished-changes indicator's per-collection freshness check.
export async function getHomeCarouselLatestUpdatedAt(): Promise<Date | null> {
  const col = await collection();
  const doc = await col.findOne({ _id: HOME_CAROUSEL_ID });
  return doc?.updatedAt ?? null;
}
