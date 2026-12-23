import { describe, expect, it } from "vitest";
import { HomeCarouselSchema, type HomeSlide } from "./home-carousel";

function slide(name: string, overrides: Partial<HomeSlide> = {}): HomeSlide {
  return {
    key: `home/slides/${name}.webp`,
    caption: "Road trip to Romford",
    visible: true,
    ...overrides,
  };
}

function parse(slides: unknown[]) {
  const now = new Date();
  return HomeCarouselSchema.safeParse({
    _id: "HOME",
    slides,
    createdAt: now,
    updatedAt: now,
  });
}

function issues(slides: unknown[]) {
  return parse(slides).error?.issues ?? [];
}

describe("HomeCarouselSchema", () => {
  it("accepts slides with unique keys, and an empty list", () => {
    expect(parse([slide("1-a"), slide("2-b", { visible: false })]).success).toBe(true);
    expect(parse([]).success).toBe(true);
  });

  it.each([
    "players/PLR000001/photo-1.webp",
    "home/slides/1.jpg",
    "home/slides/../1.webp",
  ])("rejects the key %s", (key) => {
    expect(issues([slide("1", { key })])[0].path).toEqual(["slides", 0, "key"]);
  });

  it("rejects a repeated key", () => {
    expect(issues([slide("1"), slide("1")])[0].message).toBe(
      "Slides cannot repeat the same photo key",
    );
  });

  it("allows 12 slides but not 13", () => {
    const slides = Array.from({ length: 13 }, (_, i) => slide(`${i}`));
    expect(parse(slides.slice(0, 12)).success).toBe(true);
    expect(issues(slides)[0].message).toBe("The carousel can have at most 12 slides");
  });

  it("trims captions and rejects blank or over-long ones", () => {
    expect(parse([slide("1", { caption: "  Squad  " })]).data?.slides[0].caption).toBe(
      "Squad",
    );
    expect(issues([slide("1", { caption: "   " })])[0].message).toBe(
      "Caption is required",
    );
    expect(parse([slide("1", { caption: "x".repeat(120) })]).success).toBe(true);
    expect(issues([slide("1", { caption: "x".repeat(121) })])[0].message).toBe(
      "Must be 120 characters or fewer",
    );
  });
});
