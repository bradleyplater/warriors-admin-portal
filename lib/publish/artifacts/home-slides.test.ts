import { describe, expect, it } from "vitest";
import type { HomeSlide } from "../../schemas";
import { HomeSlidesArtifactSchema } from "../schemas";
import { generateHomeSlidesArtifact } from "./home-slides";

function slide(name: string, visible: boolean): HomeSlide {
  return { key: `home/slides/${name}.webp`, caption: `Slide ${name}`, visible };
}

describe("generateHomeSlidesArtifact", () => {
  it("lists only the visible slides, in order, with just key and caption", () => {
    const artifact = generateHomeSlidesArtifact([
      slide("c", true),
      slide("b", false),
      slide("a", true),
    ]);
    expect(artifact).toEqual([
      { key: "home/slides/c.webp", caption: "Slide c" },
      { key: "home/slides/a.webp", caption: "Slide a" },
    ]);
    expect(() => HomeSlidesArtifactSchema.parse(artifact)).not.toThrow();
  });

  it("is an empty list when there are no slides or none is visible", () => {
    expect(generateHomeSlidesArtifact([])).toEqual([]);
    expect(generateHomeSlidesArtifact([slide("a", false)])).toEqual([]);
  });
});
