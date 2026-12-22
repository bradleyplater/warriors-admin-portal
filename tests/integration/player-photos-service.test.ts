import { HeadObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../lib/mongodb";
import { getS3Client } from "../../lib/s3";
import {
  createPlayer,
  deletePlayer,
  ensureIndexes,
  getPlayer,
} from "../../lib/repositories";
import {
  PlayerCreateInputSchema,
  type PlayerCreateInput,
} from "../../lib/schemas";
import {
  createPlayerWithPhoto,
  photoFromFormData,
  updatePlayerWithPhoto,
} from "../../lib/players/service";
import { deletePlayerPhotoQuietly } from "../../lib/player-photos";

// Runs against the local Docker Mongo + S3 emulator, like the other photo
// service tests.
const TEST_TEAM_ID = "TM551420";
const FIRST_NAME = "Zzphoto";

function fields(overrides: Partial<PlayerCreateInput> = {}) {
  return PlayerCreateInputSchema.safeParse({
    firstName: FIRST_NAME,
    surname: "Player",
    number: 77,
    positions: ["Forward"],
    active: true,
    teamId: TEST_TEAM_ID,
    ...overrides,
  });
}

async function jpeg(width = 1600, height = 1200): Promise<Blob> {
  const body = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 30, b: 30 },
    },
  })
    .jpeg()
    .toBuffer();
  return new File([new Uint8Array(body)], "photo.jpg", { type: "image/jpeg" });
}

async function objectExists(key: string): Promise<boolean> {
  try {
    await getS3Client().send(
      new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
    );
    return true;
  } catch {
    return false;
  }
}

async function playerObjectCount(): Promise<number> {
  const db = await getDb();
  return db.collection("Player").countDocuments({ firstName: FIRST_NAME });
}

describe("player photo service", () => {
  const keys: string[] = [];

  beforeAll(async () => {
    const db = await getDb();
    await ensureIndexes(db);
    await db
      .collection("Player")
      .deleteMany({
        $or: [{ firstName: FIRST_NAME }, { number: { $in: [77, 78] } }],
      });
  });

  afterEach(async () => {
    const db = await getDb();
    const players = await db
      .collection<{ _id: string; photo?: { key: string } }>("Player")
      .find({ firstName: FIRST_NAME })
      .toArray();
    for (const player of players) {
      if (player.photo) keys.push(player.photo.key);
      await deletePlayer(player._id).catch(() => undefined);
    }
    while (keys.length > 0) await deletePlayerPhotoQuietly(keys.pop()!);
  });

  async function created(
    result: Awaited<ReturnType<typeof createPlayerWithPhoto>>,
  ) {
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    return result.player;
  }

  it("treats an empty file input as no photo", () => {
    expect(photoFromFormData(new File([], ""))).toBeUndefined();
    expect(photoFromFormData(null)).toBeUndefined();
  });

  it("creates a player without a photo", async () => {
    const player = await created(
      await createPlayerWithPhoto(fields(), undefined),
    );
    expect(player.photo).toBeUndefined();
  });

  it("creates a player with a processed WebP photo under its own prefix", async () => {
    const before = Date.now();
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    expect(player.photo?.key).toMatch(
      new RegExp(`^players/${player._id}/photo-\\d+\\.webp$`),
    );
    expect(
      Number(/photo-(\d+)/.exec(player.photo!.key)![1]),
    ).toBeGreaterThanOrEqual(before);
    expect(await objectExists(player.photo!.key)).toBe(true);
    expect((await getPlayer(player._id))?.photo).toEqual(player.photo);
  });

  it("returns both field and photo errors and writes nothing", async () => {
    const gif = new File(
      [
        new Uint8Array(
          await sharp({
            create: { width: 10, height: 10, channels: 3, background: "#000" },
          })
            .gif()
            .toBuffer(),
        ),
      ],
      "x.gif",
      { type: "image/gif" },
    );
    const result = await createPlayerWithPhoto(fields({ positions: [] }), gif);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.positions).toBeDefined();
      expect(result.errors.photo).toEqual([
        "Photo must be a JPEG, PNG or WebP image",
      ]);
    }
    expect(await playerObjectCount()).toBe(0);
  });

  it("rejects a duplicate shirt number before uploading anything", async () => {
    await created(await createPlayerWithPhoto(fields(), undefined));
    const result = await createPlayerWithPhoto(fields(), await jpeg());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.number).toBeDefined();
    expect(await playerObjectCount()).toBe(1);
  });

  it("removes the new player when the upload fails", async () => {
    const bucket = process.env.S3_BUCKET;
    process.env.S3_BUCKET = "zz-no-such-bucket";
    try {
      await expect(
        createPlayerWithPhoto(fields(), await jpeg()),
      ).rejects.toThrow();
    } finally {
      process.env.S3_BUCKET = bucket;
    }
    expect(await playerObjectCount()).toBe(0);
  });

  it("keeps the photo when the edit form is saved without a file", async () => {
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    const result = await updatePlayerWithPhoto(
      player._id,
      fields({ nickname: "Snap" }),
      undefined,
      false,
    );
    const updated = await created(result);
    expect(updated.nickname).toBe("Snap");
    expect(updated.photo).toEqual(player.photo);
    expect(await objectExists(player.photo!.key)).toBe(true);
  });

  it("replaces a photo with a fresh key and deletes the old object", async () => {
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await created(
      await updatePlayerWithPhoto(
        player._id,
        fields(),
        await jpeg(800, 1000),
        false,
      ),
    );
    expect(updated.photo?.key).not.toBe(player.photo?.key);
    expect(await objectExists(updated.photo!.key)).toBe(true);
    expect(await objectExists(player.photo!.key)).toBe(false);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(
      player.updatedAt.getTime(),
    );
  });

  it("keeps the old photo when the replacement's update fails", async () => {
    const other = await createPlayer({
      firstName: FIRST_NAME,
      surname: "Other",
      number: 78,
      positions: ["Defence"],
      active: true,
      teamId: TEST_TEAM_ID,
    });
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    const db = await getDb();
    const keysBefore = (
      await db.collection("Player").findOne({ _id: player._id as never })
    )?.photo;

    const result = await updatePlayerWithPhoto(
      player._id,
      fields({ number: other.number }),
      await jpeg(),
      false,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.number).toBeDefined();
    expect((await getPlayer(player._id))?.photo).toEqual(keysBefore);
    expect(await objectExists(player.photo!.key)).toBe(true);
  });

  it("removes a photo and deletes its object", async () => {
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    const updated = await created(
      await updatePlayerWithPhoto(player._id, fields(), undefined, true),
    );
    expect(updated.photo).toBeUndefined();
    const db = await getDb();
    const raw = await db
      .collection("Player")
      .findOne({ _id: player._id as never });
    expect(raw && "photo" in raw).toBe(false);
    expect(await objectExists(player.photo!.key)).toBe(false);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(
      player.updatedAt.getTime(),
    );
  });

  it("lets a new file win over the remove tick", async () => {
    const player = await created(
      await createPlayerWithPhoto(fields(), await jpeg()),
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await created(
      await updatePlayerWithPhoto(player._id, fields(), await jpeg(), true),
    );
    expect(updated.photo).toBeDefined();
    expect(updated.photo?.key).not.toBe(player.photo?.key);
  });
});
