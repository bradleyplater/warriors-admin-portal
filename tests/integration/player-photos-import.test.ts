import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../lib/mongodb";
import { createPlayer, deletePlayer, getPlayer } from "../../lib/repositories";
import { importPlayerPhotos } from "../../lib/players/import-photos";
import { deletePlayerPhotoQuietly } from "../../lib/player-photos";

// Runs against the local Docker Mongo + S3 emulator.
const FIRST_NAME = "Zzimport";

async function writeJpeg(dir: string, name: string) {
  const body = await sharp({
    create: {
      width: 2400,
      height: 1600,
      channels: 3,
      background: { r: 20, g: 120, b: 60 },
    },
  })
    .jpeg()
    .toBuffer();
  await writeFile(join(dir, name), body);
}

async function inactivePlayer(surname: string) {
  return createPlayer({
    firstName: FIRST_NAME,
    surname,
    positions: ["Forward"],
    active: false,
    teamId: "TM551420",
  });
}

describe("importPlayerPhotos", () => {
  let dir: string;

  beforeAll(async () => {
    const db = await getDb();
    await db.collection("Player").deleteMany({ firstName: FIRST_NAME });
  });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "player-photos-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    const db = await getDb();
    const players = await db
      .collection<{ _id: string; photo?: { key: string } }>("Player")
      .find({ firstName: FIRST_NAME })
      .toArray();
    for (const player of players) {
      if (player.photo) await deletePlayerPhotoQuietly(player.photo.key);
      await deletePlayer(player._id);
    }
  });

  it("writes nothing on a dry run", async () => {
    const player = await inactivePlayer("Dry");
    await writeJpeg(dir, `${player._id}.jpg`);

    const lines = await importPlayerPhotos(dir, { apply: false });
    expect(lines).toEqual([
      expect.objectContaining({
        result: "import",
        playerId: player._id,
        width: 1200,
        height: 800,
      }),
    ]);
    expect(lines[0]).not.toHaveProperty("key");
    expect((await getPlayer(player._id))?.photo).toBeUndefined();
  });

  it("imports a matching file, skips unknown files, and is a no-op when re-run", async () => {
    const player = await inactivePlayer("Apply");
    await writeJpeg(dir, `${player._id}.jpg`);
    await writeJpeg(dir, "PLR000000.jpg");
    await writeFile(join(dir, "README.txt"), "not a photo");

    const lines = await importPlayerPhotos(dir, { apply: true });
    const imported = lines.find((line) => line.file === `${player._id}.jpg`);
    expect(imported).toMatchObject({ result: "import", playerId: player._id });
    expect(lines.find((line) => line.file === "PLR000000.jpg")).toMatchObject({
      result: "skip",
      reason: "no such player",
    });
    expect(lines.find((line) => line.file === "README.txt")?.result).toBe(
      "skip",
    );

    const stored = await getPlayer(player._id);
    expect(stored?.photo?.key).toMatch(
      new RegExp(`^players/${player._id}/photo-\\d+\\.webp$`),
    );

    const again = await importPlayerPhotos(dir, { apply: true });
    expect(
      again.find((line) => line.file === `${player._id}.jpg`),
    ).toMatchObject({
      result: "skip",
      reason: "already has a photo",
    });
    expect((await getPlayer(player._id))?.photo).toEqual(stored?.photo);
  });

  it("reports a damaged file and carries on", async () => {
    const broken = await inactivePlayer("Broken");
    const fine = await inactivePlayer("Fine");
    await writeFile(join(dir, `${broken._id}.jpg`), "not really a jpeg");
    await writeJpeg(dir, `${fine._id}.jpg`);

    const lines = await importPlayerPhotos(dir, { apply: true });
    expect(
      lines.find((line) => line.file === `${broken._id}.jpg`)?.result,
    ).toBe("fail");
    expect((await getPlayer(fine._id))?.photo).toBeDefined();
  });
});
