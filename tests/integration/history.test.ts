import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { GET } from "../../app/history/photos/[owner]/[name]/route";
import {
  removeHistoryPhoto,
  saveHistoryPhoto,
} from "../../lib/history/service";
import { getDb } from "../../lib/mongodb";
import { getS3Client } from "../../lib/s3";
import { runPublish } from "../../lib/publish/run";
import { getPublishStatus } from "../../lib/publish/status";
import {
  addHistoryEvent,
  addHistorySeason,
  DuplicateHistorySeasonError,
  getHistory,
  getHistoryLatestUpdatedAt,
  getHistorySeason,
  HistoryEventLimitReachedError,
  listGames,
  NotFoundError,
  removeHistoryEvent,
  updateHistoryEvent,
  updateHistoryIntro,
  updateHistorySeason,
} from "../../lib/repositories";
import type { History, HistoryPhotoOwner } from "../../lib/schemas";

// Runs against the local Docker Mongo + S3 emulator. There is only one
// timeline per database, so whatever a developer has there is set aside for
// the run and put back afterwards.

const SEASON = "SSN2526";
const OWNERS: [string, HistoryPhotoOwner][] = [
  ["intro", "intro"],
  ["season", { seasonId: SEASON }],
];

async function historyCollection() {
  return (await getDb()).collection<History>("History");
}

const typed = (title: string, date = "2026-01-01") => ({
  title,
  date,
  featured: false,
});

async function titles(): Promise<string[]> {
  return (await getHistorySeason(SEASON))!.events.map((event) => event.title);
}

async function image(format: "jpeg" | "gif" = "jpeg"): Promise<Blob> {
  const bytes = await sharp({
    create: { width: 400, height: 300, channels: 3, background: "#c33" },
  })
    .toFormat(format)
    .toBuffer();
  return new Blob([new Uint8Array(bytes)]);
}

async function storedKeys(): Promise<string[]> {
  const listed = await getS3Client().send(
    new ListObjectsV2Command({
      Bucket: process.env.S3_BUCKET,
      Prefix: "history/",
    }),
  );
  return (listed.Contents ?? []).map((object) => object.Key!);
}

async function photoOf(owner: HistoryPhotoOwner) {
  const { intro, seasons } = await getHistory();
  return owner === "intro"
    ? intro.photo
    : seasons.find((season) => season.seasonId === owner.seasonId)?.photo;
}

describe("history", () => {
  let original: History | null;
  let keysBefore: string[];
  const newKeys = async () =>
    (await storedKeys()).filter((key) => !keysBefore.includes(key));

  beforeAll(async () => {
    original = await (await historyCollection()).findOne({ _id: "HISTORY" });
  });
  beforeEach(async () => {
    await (await historyCollection()).deleteMany({});
    keysBefore = await storedKeys();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const key of await newKeys()) {
      await getS3Client().send(
        new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
      );
    }
  });
  afterAll(async () => {
    const col = await historyCollection();
    await col.deleteMany({});
    if (original) await col.insertOne(original);
  });

  describe("repository", () => {
    it("is empty with no document, and the first save creates it", async () => {
      expect(await getHistory()).toEqual({ intro: {}, seasons: [] });
      expect(await getHistoryLatestUpdatedAt()).toBeNull();
      await updateHistoryIntro({ heading: "Heading" });
      expect(await getHistory()).toEqual({
        intro: { heading: "Heading" },
        seasons: [],
      });
    });

    it("adds a season once, hidden", async () => {
      await addHistorySeason(SEASON);
      expect(await getHistorySeason(SEASON)).toEqual({
        seasonId: SEASON,
        visible: false,
        alternateIds: [],
        events: [],
      });
      await expect(addHistorySeason(SEASON)).rejects.toBeInstanceOf(
        DuplicateHistorySeasonError,
      );
    });

    it("saves details without touching the photo or events, and clears blanks", async () => {
      await addHistorySeason(SEASON);
      await addHistoryEvent(SEASON, typed("event"));
      await saveHistoryPhoto(
        { seasonId: SEASON },
        { photo: await image(), alt: "Alt" },
      );
      const before = (await getHistorySeason(SEASON))!;

      await updateHistorySeason(SEASON, {
        visible: true,
        headline: "Champions",
        captainId: "PLR100001",
        alternateIds: ["PLR100002"],
        coach: undefined,
      });
      expect(await getHistorySeason(SEASON)).toEqual({
        seasonId: SEASON,
        visible: true,
        headline: "Champions",
        captainId: "PLR100001",
        alternateIds: ["PLR100002"],
        photo: before.photo,
        events: before.events,
      });

      await updateHistorySeason(SEASON, { visible: true, alternateIds: [] });
      const cleared = await getHistorySeason(SEASON);
      expect(cleared).not.toHaveProperty("headline");
      expect(cleared).not.toHaveProperty("captainId");
    });

    it("edits and deletes events by id", async () => {
      await addHistorySeason(SEASON);
      const first = await addHistoryEvent(SEASON, typed("first"));
      const second = await addHistoryEvent(SEASON, typed("second"));
      await updateHistoryEvent(SEASON, first, {
        title: "about a game",
        gameId: "GME100001",
        featured: true,
      });
      expect((await getHistorySeason(SEASON))!.events[0]).toEqual({
        _id: first,
        title: "about a game",
        gameId: "GME100001",
        featured: true,
      });
      await removeHistoryEvent(SEASON, first);
      expect(
        (await getHistorySeason(SEASON))!.events.map((e) => e._id),
      ).toEqual([second]);
    });

    it("keeps both of two changes made at the same time", async () => {
      await addHistorySeason(SEASON);
      const a = await addHistoryEvent(SEASON, typed("a"));
      const b = await addHistoryEvent(SEASON, typed("b"));
      await Promise.all([
        updateHistoryEvent(SEASON, a, typed("a2")),
        updateHistoryEvent(SEASON, b, typed("b2")),
        updateHistoryIntro({ heading: "Heading" }),
      ]);
      expect(await titles()).toEqual(["a2", "b2"]);
      expect((await getHistory()).intro).toEqual({ heading: "Heading" });
    });

    it("keeps both of two first saves made at the same time", async () => {
      await Promise.all([
        addHistorySeason(SEASON),
        updateHistoryIntro({ heading: "Heading" }),
      ]);
      const history = await getHistory();
      expect(history.intro).toEqual({ heading: "Heading" });
      expect(history.seasons).toHaveLength(1);
    });

    it("refuses a 21st event", async () => {
      await addHistorySeason(SEASON);
      for (let i = 0; i < 20; i++) {
        await addHistoryEvent(SEASON, typed(`event ${i}`));
      }
      await expect(
        addHistoryEvent(SEASON, typed("one too many")),
      ).rejects.toBeInstanceOf(HistoryEventLimitReachedError);
      expect(await titles()).toHaveLength(20);
    });

    it("changes nothing for a season or event that isn't there", async () => {
      await addHistorySeason(SEASON);
      await addHistoryEvent(SEASON, typed("event"));
      const before = await getHistory();
      const missing = [
        addHistoryEvent("SSN9998", typed("x")),
        updateHistorySeason("SSN9998", { visible: true, alternateIds: [] }),
        updateHistoryEvent(SEASON, "HEV999999", typed("x")),
        removeHistoryEvent(SEASON, "HEV999999"),
      ];
      for (const result of await Promise.allSettled(missing)) {
        expect(result.status === "rejected" && result.reason).toBeInstanceOf(
          NotFoundError,
        );
      }
      expect(await getHistory()).toEqual(before);
    });

    it("advances updatedAt on every kind of change", async () => {
      let last = 0;
      const expectAdvanced = async (change: Promise<unknown>) => {
        await change;
        const at = (await getHistoryLatestUpdatedAt())!.getTime();
        expect(at).toBeGreaterThan(last);
        last = at;
        await new Promise((resolve) => setTimeout(resolve, 5));
      };
      await expectAdvanced(updateHistoryIntro({ heading: "x" }));
      await expectAdvanced(addHistorySeason(SEASON));
      await expectAdvanced(
        updateHistorySeason(SEASON, { visible: true, alternateIds: [] }),
      );
      await expectAdvanced(addHistoryEvent(SEASON, typed("x")));
      const id = (await getHistorySeason(SEASON))!.events[0]!._id;
      await expectAdvanced(updateHistoryEvent(SEASON, id, typed("y")));
      await expectAdvanced(removeHistoryEvent(SEASON, id));
    });
  });

  describe.each(OWNERS)("%s photo", (_name, owner) => {
    const prefix = owner === "intro" ? "history/intro/" : `history/${SEASON}/`;

    beforeEach(async () => {
      await addHistorySeason(SEASON);
    });

    it("adds, re-words, replaces and removes a photo", async () => {
      expect(
        await saveHistoryPhoto(owner, { photo: await image(), alt: " Alt " }),
      ).toEqual({ ok: true });
      const first = (await photoOf(owner))!;
      expect(first.alt).toBe("Alt");
      expect(first.key.startsWith(prefix)).toBe(true);
      expect(await newKeys()).toEqual([first.key]);

      // No file: the same photo, with new text.
      await saveHistoryPhoto(owner, { photo: undefined, alt: "New" });
      expect(await photoOf(owner)).toEqual({ key: first.key, alt: "New" });

      await saveHistoryPhoto(owner, { photo: await image(), alt: "Second" });
      const second = (await photoOf(owner))!;
      expect(second.key).not.toBe(first.key);
      expect(await newKeys()).toEqual([second.key]);

      await removeHistoryPhoto(owner);
      expect(await photoOf(owner)).toBeUndefined();
      expect(await newKeys()).toEqual([]);
    });

    it("stores nothing when the text or file is invalid", async () => {
      const save = async (photo: Blob | undefined, alt: string) =>
        saveHistoryPhoto(owner, { photo, alt });
      expect(await save(await image(), " ")).toEqual({
        ok: false,
        errors: { alt: ["Description is required"] },
      });
      expect(await save(undefined, "Alt")).toEqual({
        ok: false,
        errors: { photo: ["Choose a photo to upload"] },
      });
      expect(await save(await image("gif"), "Alt")).toEqual({
        ok: false,
        errors: { photo: ["Photo must be a JPEG, PNG or WebP image"] },
      });
      const big = new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]);
      expect(await save(big, "Alt")).toEqual({
        ok: false,
        errors: { photo: ["Photo must be 25 MB or smaller"] },
      });
      expect(await photoOf(owner)).toBeUndefined();
      expect(await newKeys()).toEqual([]);
    });

    it("deletes the new object when it can't be recorded", async () => {
      // Breaks the stored document straight after the photo is uploaded, so
      // the update that follows is refused.
      const client = getS3Client();
      const realSend = client.send.bind(client) as (
        command: unknown,
      ) => Promise<unknown>;
      let uploaded = 0;
      vi.spyOn(client, "send").mockImplementationOnce(
        async (command: unknown) => {
          const response = await realSend(command);
          uploaded = (await newKeys()).length;
          await (
            await historyCollection()
          ).updateOne(
            { _id: "HISTORY" },
            { $set: { seasons: "broken" as never } },
          );
          return response as never;
        },
      );
      await expect(
        saveHistoryPhoto(owner, { photo: await image(), alt: "Alt" }),
      ).rejects.toThrow();
      expect(uploaded).toBe(1);
      expect(await newKeys()).toEqual([]);
    });

    it("removes the photo even if the S3 delete fails", async () => {
      await saveHistoryPhoto(owner, { photo: await image(), alt: "Alt" });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(getS3Client(), "send").mockImplementationOnce(() =>
        Promise.reject(new Error("S3 is down")),
      );
      await removeHistoryPhoto(owner);
      expect(await photoOf(owner)).toBeUndefined();
    });

    it("previews only the photo in use", async () => {
      await saveHistoryPhoto(owner, { photo: await image(), alt: "Alt" });
      const [, folder, name] = (await photoOf(owner))!.key.split("/");
      const get = (segment: string, file: string) =>
        GET(new Request("http://localhost"), {
          params: Promise.resolve({ owner: segment, name: file }),
        });
      const ok = await get(folder!, name!);
      expect(ok.status).toBe(200);
      expect(ok.headers.get("Content-Type")).toBe("image/webp");
      expect((await get(folder!, "unknown.webp")).status).toBe(404);
      expect((await get("SSN9998", name!)).status).toBe(404);
    });
  });

  it("refuses a photo for a season that isn't on the timeline", async () => {
    expect(
      await saveHistoryPhoto(
        { seasonId: SEASON },
        { photo: await image(), alt: "Alt" },
      ),
    ).toEqual({
      ok: false,
      errors: { form: ["This season isn't on the timeline"] },
    });
    expect(await newKeys()).toEqual([]);
  });

  it("publishes visible seasons, and a deleted event counts as unpublished", async () => {
    const game = (await listGames())[0]!;
    await addHistorySeason(game.seasonId);
    await updateHistorySeason(game.seasonId, {
      visible: true,
      alternateIds: [],
    });
    const id = await addHistoryEvent(game.seasonId, {
      title: "A game",
      gameId: game._id,
      featured: false,
    });
    const hidden = game.seasonId === SEASON ? "SSN2425" : SEASON;
    await addHistorySeason(hidden);

    const publish = await runPublish();
    try {
      const read = async (Key: string) => {
        const object = await getS3Client().send(
          new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key }),
        );
        return JSON.parse(await object.Body!.transformToString());
      };
      const history = await read("history.json");
      expect(history.seasons).toHaveLength(1);
      const [event] = history.seasons[0].events;
      const result = (await read("results.json")).find(
        (candidate: { date: string }) => candidate.date === event.game.id,
      );
      expect(event).toMatchObject({
        title: "A game",
        game: {
          opponent: result.opponentTeam,
          warriorsScore: result.score.warriorsScore,
          opponentScore: result.score.opponentScore,
        },
      });

      expect((await getPublishStatus()).hasUnpublishedChanges).toBe(false);
      await removeHistoryEvent(game.seasonId, id);
      expect((await getPublishStatus()).hasUnpublishedChanges).toBe(true);
    } finally {
      await (
        await getDb()
      )
        .collection<{ _id: string }>("publishes")
        .deleteOne({ _id: publish._id });
    }
  });
});
