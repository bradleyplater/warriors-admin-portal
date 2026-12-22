import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { listPlayers, updatePlayer } from "../repositories";
import {
  deletePlayerPhotoQuietly,
  processPlayerPhoto,
  uploadPlayerPhoto,
} from "../player-photos";

// One-off import of the website's bundled player photos
// (public/images/players/<playerId>.jpg) into S3 (add-player-photos D8).
// Delete this and its CLI once it has run against prod.

export type ImportLine =
  | {
      file: string;
      result: "import";
      playerId: string;
      name: string;
      width: number;
      height: number;
      key?: string;
    }
  | { file: string; result: "skip"; reason: string }
  | { file: string; result: "fail"; reason: string };

const PLAYER_FILE = /^(PLR\d+)\.jpe?g$/i;

export async function importPlayerPhotos(
  dir: string,
  { apply }: { apply: boolean },
): Promise<ImportLine[]> {
  const files = (await readdir(dir)).sort();
  const players = new Map(
    (await listPlayers()).map((player) => [player._id, player]),
  );
  const lines: ImportLine[] = [];

  for (const file of files) {
    const match = PLAYER_FILE.exec(file);
    if (!match) {
      lines.push({ file, result: "skip", reason: "not a <playerId>.jpg file" });
      continue;
    }
    const player = players.get(match[1].toUpperCase());
    if (!player) {
      lines.push({ file, result: "skip", reason: "no such player" });
      continue;
    }
    if (player.photo) {
      lines.push({ file, result: "skip", reason: "already has a photo" });
      continue;
    }

    // One bad file must not stop the rest.
    let uploadedKey: string | undefined;
    try {
      const processed = await processPlayerPhoto(
        new Uint8Array(await readFile(join(dir, file))),
      );
      if (!processed.ok) {
        lines.push({ file, result: "fail", reason: processed.error });
        continue;
      }
      const line: ImportLine = {
        file,
        result: "import",
        playerId: player._id,
        name: `${player.firstName} ${player.surname}`,
        width: processed.width,
        height: processed.height,
      };
      if (apply) {
        const uploaded = await uploadPlayerPhoto(player._id, processed.body);
        uploadedKey = uploaded.key;
        await updatePlayer(player._id, { photo: uploaded });
        line.key = uploaded.key;
      }
      lines.push(line);
    } catch (error) {
      if (uploadedKey) await deletePlayerPhotoQuietly(uploadedKey);
      lines.push({
        file,
        result: "fail",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return lines;
}
