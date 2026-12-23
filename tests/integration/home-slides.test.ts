import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/home-slides/photos/[name]/route";
import { getDb } from "../../lib/mongodb";
import { getS3Client } from "../../lib/s3";
import {
  addHomeSlideWithPhoto,
  deleteHomeSlideWithPhoto,
} from "../../lib/home-slides/service";
import { runPublish } from "../../lib/publish/run";
import { getPublishStatus } from "../../lib/publish/status";
import {
  addHomeSlide,
  getHomeCarouselLatestUpdatedAt,
  HomeSlideLimitReachedError,
  listHomeSlides,
  moveHomeSlide,
  NotFoundError,
  removeHomeSlide,
  updateHomeSlide,
} from "../../lib/repositories";
import type { HomeCarousel } from "../../lib/schemas";

// Runs against the local Docker Mongo + S3 emulator. There is only one
// carousel per database, so whatever a developer has there is set aside
// for the run and put back afterwards.

const key = (name: string) => `home/slides/${name}.webp`;
const captions = async () => (await listHomeSlides()).map((s) => s.caption);

async function carousel() {
  return (await getDb()).collection<HomeCarousel>("HomeCarousel");
}

async function jpeg(width = 3000, height = 2000): Promise<Blob> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .withExif({ IFD0: { Copyright: "secret" } })
    .jpeg()
    .toBuffer();
  return new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
}

async function storedKeys(): Promise<string[]> {
  const listed = await getS3Client().send(
    new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET, Prefix: "home/slides/" }),
  );
  return (listed.Contents ?? []).map((object) => object.Key!);
}

async function seed(...names: string[]) {
  for (const name of names) {
    await addHomeSlide({ key: key(name), caption: name, visible: true });
  }
}

describe("home slides", () => {
  let original: HomeCarousel | null;
  let keysBefore: string[];

  beforeAll(async () => {
    original = await (await carousel()).findOne({ _id: "HOME" });
  });
  beforeEach(async () => {
    await (await carousel()).deleteMany({});
    keysBefore = await storedKeys();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const stored of await storedKeys()) {
      if (keysBefore.includes(stored)) continue;
      await getS3Client().send(
        new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: stored }),
      );
    }
  });
  afterAll(async () => {
    const col = await carousel();
    await col.deleteMany({});
    if (original) await col.insertOne(original);
  });

  describe("repository", () => {
    it("is empty with no document, and the first add creates it", async () => {
      expect(await listHomeSlides()).toEqual([]);
      expect(await getHomeCarouselLatestUpdatedAt()).toBeNull();
      await seed("a", "b");
      expect(await captions()).toEqual(["a", "b"]);
    });

    it("concurrent adds never go past 12 slides", async () => {
      await seed(...Array.from({ length: 11 }, (_, i) => `s${i}`));
      const results = await Promise.allSettled(
        ["x", "y", "z"].map((name) =>
          addHomeSlide({ key: key(name), caption: name, visible: true }),
        ),
      );
      const refused = results.filter((r) => r.status === "rejected");
      expect(refused).toHaveLength(2);
      expect(refused[0].reason).toBeInstanceOf(HomeSlideLimitReachedError);
      expect(await listHomeSlides()).toHaveLength(12);
    });

    it("concurrent first adds both land", async () => {
      await Promise.all([seed("a"), seed("b")]);
      expect((await captions()).sort()).toEqual(["a", "b"]);
    });

    it("moves slides, leaving the order alone at the ends", async () => {
      await seed("a", "b", "c");
      await moveHomeSlide(key("c"), "earlier");
      expect(await captions()).toEqual(["a", "c", "b"]);
      await moveHomeSlide(key("a"), "earlier");
      await moveHomeSlide(key("b"), "later");
      expect(await captions()).toEqual(["a", "c", "b"]);
      await moveHomeSlide(key("a"), "later");
      expect(await captions()).toEqual(["c", "a", "b"]);
    });

    it("edits caption and visibility in place", async () => {
      await seed("a", "b");
      await updateHomeSlide(key("a"), { caption: "  New  ", visible: false });
      expect(await listHomeSlides()).toEqual([
        { key: key("a"), caption: "New", visible: false },
        { key: key("b"), caption: "b", visible: true },
      ]);
    });

    it("changes nothing for a slide that is gone", async () => {
      await seed("a");
      await expect(
        updateHomeSlide(key("gone"), { caption: "x", visible: true }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(removeHomeSlide(key("gone"))).rejects.toBeInstanceOf(NotFoundError);
      expect(await captions()).toEqual(["a"]);
    });

    it("advances updatedAt on every kind of change", async () => {
      let last = 0;
      const expectAdvanced = async () => {
        const at = (await getHomeCarouselLatestUpdatedAt())!.getTime();
        expect(at).toBeGreaterThan(last);
        last = at;
        await new Promise((resolve) => setTimeout(resolve, 5));
      };
      await seed("a", "b");
      await expectAdvanced();
      await updateHomeSlide(key("a"), { caption: "x", visible: true });
      await expectAdvanced();
      await moveHomeSlide(key("a"), "later");
      await expectAdvanced();
      await removeHomeSlide(key("a"));
      await expectAdvanced();
    });
  });

  describe("service", () => {
    it("processes, stores and records a slide", async () => {
      const result = await addHomeSlideWithPhoto({
        caption: " Road trip ",
        visible: false,
        photo: await jpeg(),
      });
      if (!result.ok) throw new Error(JSON.stringify(result.errors));
      expect(result.key).toMatch(/^home\/slides\/\d+-[0-9a-f]{6}\.webp$/);
      expect(await listHomeSlides()).toEqual([
        { key: result.key, caption: "Road trip", visible: false },
      ]);

      const object = await getS3Client().send(
        new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: result.key }),
      );
      expect(object.ContentType).toBe("image/webp");
      const stored = await sharp(await object.Body!.transformToByteArray()).metadata();
      expect([stored.format, stored.width, stored.height]).toEqual(["webp", 2025, 1350]);
      expect(stored.exif).toBeUndefined();
    });

    it("stores nothing when the caption or the photo is invalid", async () => {
      const gif = await sharp({
        create: { width: 10, height: 10, channels: 3, background: "#000" },
      })
        .gif()
        .toBuffer();
      const photo = await jpeg(400, 300);
      const add = (caption: unknown, file: Blob | undefined) =>
        addHomeSlideWithPhoto({ caption, visible: true, photo: file });

      expect(await add("  ", photo)).toEqual({
        ok: false,
        errors: { caption: ["Caption is required"] },
      });
      expect(await add("ok", undefined)).toEqual({
        ok: false,
        errors: { photo: ["Choose a photo to upload"] },
      });
      expect(await add("ok", new Blob([new Uint8Array(gif)]))).toEqual({
        ok: false,
        errors: { photo: ["Photo must be a JPEG, PNG or WebP image"] },
      });
      expect(await add("ok", new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]))).toEqual({
        ok: false,
        errors: { photo: ["Photo must be 25 MB or smaller"] },
      });
      expect(await listHomeSlides()).toEqual([]);
      expect(await storedKeys()).toEqual(keysBefore);
    });

    it("refuses a 13th slide without leaving an object", async () => {
      await seed(...Array.from({ length: 12 }, (_, i) => `s${i}`));
      expect(
        await addHomeSlideWithPhoto({
          caption: "x",
          visible: true,
          photo: await jpeg(400, 300),
        }),
      ).toEqual({
        ok: false,
        errors: { form: ["The carousel can have at most 12 slides"] },
      });
      expect(await storedKeys()).toEqual(keysBefore);
    });

    it("deletes the new object when the slide can't be recorded", async () => {
      // Breaks the stored document straight after the photo is uploaded, so
      // the database refuses the add that follows.
      const client = getS3Client();
      const realSend = client.send.bind(client) as (command: unknown) => Promise<unknown>;
      let uploaded = false;
      vi.spyOn(client, "send").mockImplementationOnce(async (command: unknown) => {
        const response = await realSend(command);
        uploaded = (await storedKeys()).length === keysBefore.length + 1;
        await (await carousel()).insertOne({
          _id: "HOME",
          slides: "broken",
        } as unknown as HomeCarousel);
        return response as never;
      });
      await expect(
        addHomeSlideWithPhoto({
          caption: "x",
          visible: true,
          photo: await jpeg(400, 300),
        }),
      ).rejects.toThrow();
      expect(uploaded).toBe(true);
      expect(await storedKeys()).toEqual(keysBefore);
    });

    it("deletes the slide and its object, even if the S3 delete fails", async () => {
      const add = async (caption: string) => {
        const result = await addHomeSlideWithPhoto({
          caption,
          visible: true,
          photo: await jpeg(400, 300),
        });
        if (!result.ok) throw new Error(JSON.stringify(result.errors));
        return result.key;
      };
      const first = await add("first");
      const second = await add("second");

      await deleteHomeSlideWithPhoto(first);
      expect(await captions()).toEqual(["second"]);
      await expect(
        getS3Client().send(
          new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: first }),
        ),
      ).rejects.toThrow();

      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(getS3Client(), "send").mockImplementationOnce(() =>
        Promise.reject(new Error("S3 is down")),
      );
      await deleteHomeSlideWithPhoto(second);
      expect(await listHomeSlides()).toEqual([]);
    });
  });

  it("previews only photos on the carousel", async () => {
    const result = await addHomeSlideWithPhoto({
      caption: "x",
      visible: true,
      photo: await jpeg(400, 300),
    });
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    await seed("no-object");
    const get = (name: string) =>
      GET(new Request("http://localhost"), { params: Promise.resolve({ name }) });

    const ok = await get(result.key.slice("home/slides/".length));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Content-Type")).toBe("image/webp");
    expect(ok.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect((await get("unknown.webp")).status).toBe(404);
    expect((await get("no-object.webp")).status).toBe(404);
  });

  it("publishes the visible slides, and a delete counts as unpublished", async () => {
    await seed("a", "b", "c");
    await updateHomeSlide(key("b"), { caption: "b", visible: false });
    const publish = await runPublish();
    try {
      const object = await getS3Client().send(
        new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: "home-slides.json" }),
      );
      expect(JSON.parse(await object.Body!.transformToString())).toEqual([
        { key: key("a"), caption: "a" },
        { key: key("c"), caption: "c" },
      ]);

      expect((await getPublishStatus()).hasUnpublishedChanges).toBe(false);
      await removeHomeSlide(key("a"));
      expect((await getPublishStatus()).hasUnpublishedChanges).toBe(true);
    } finally {
      await (await getDb())
        .collection<{ _id: string }>("publishes")
        .deleteOne({ _id: publish._id });
    }
  });
});
