import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, PHOTO_FORMAT_ERROR } from "./photos";
import { buildPlayerPhotoKey, processPlayerPhoto } from "./player-photos";
import { PlayerPhotoSchema } from "./schemas";

// Images are generated rather than committed, so there are no binary fixtures.
function image(width: number, height: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 30, g: 90, b: 160 },
    },
  });
}

async function processOk(input: Uint8Array) {
  const result = await processPlayerPhoto(input);
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result;
}

describe("processPlayerPhoto", () => {
  it("scales a large camera photo down to fit 1200×1200 without cropping", async () => {
    const result = await processOk(await image(5568, 3712).jpeg().toBuffer());
    expect([result.width, result.height]).toEqual([1200, 800]);
  });

  it("fits a portrait photo by its height", async () => {
    const result = await processOk(await image(1536, 2048).jpeg().toBuffer());
    expect([result.width, result.height]).toEqual([900, 1200]);
  });

  it("does not enlarge a small photo", async () => {
    const result = await processOk(await image(570, 426).jpeg().toBuffer());
    expect([result.width, result.height]).toEqual([570, 426]);
  });

  it("outputs WebP", async () => {
    const result = await processOk(await image(400, 300).png().toBuffer());
    expect((await sharp(result.body).metadata()).format).toBe("webp");
  });

  it("strips GPS metadata", async () => {
    const withGps = await image(800, 600)
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 34/1 0/1" } })
      .toBuffer();
    const result = await processOk(withGps);
    expect((await sharp(result.body).metadata()).exif).toBeUndefined();
  });

  it("rejects a GIF and non-image bytes", async () => {
    const gif = await image(100, 100).gif().toBuffer();
    expect(await processPlayerPhoto(gif)).toEqual({
      ok: false,
      error: PHOTO_FORMAT_ERROR,
    });
    const garbage = new TextEncoder().encode("not a photo");
    expect(await processPlayerPhoto(garbage)).toEqual({
      ok: false,
      error: PHOTO_FORMAT_ERROR,
    });
  });

  it("rejects a file over 25 MB before decoding it", async () => {
    expect(
      await processPlayerPhoto(new Uint8Array(MAX_PHOTO_BYTES + 1)),
    ).toEqual({
      ok: false,
      error: "Photo must be 25 MB or smaller",
    });
  });
});

describe("buildPlayerPhotoKey", () => {
  it("builds a WebP key under the player's prefix that the schema accepts", () => {
    const key = buildPlayerPhotoKey("PLR000001", new Date(1761500000000));
    expect(key).toBe("players/PLR000001/photo-1761500000000.webp");
    expect(PlayerPhotoSchema.safeParse({ key }).success).toBe(true);
  });
});
