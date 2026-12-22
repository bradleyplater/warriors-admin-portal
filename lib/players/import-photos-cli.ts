import { getMongoClient } from "../mongodb";
import { importPlayerPhotos } from "./import-photos";

// npm run players:import-photos -- <website>/public/images/players [--apply]
// One-off import of the website's bundled player photos (add-player-photos
// D8). A dry run unless --apply is passed. Delete once it has run on prod.
async function main(): Promise<void> {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set");
  }
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const dir = args.find((arg) => arg !== "--apply");
  if (!dir) {
    throw new Error(
      "Usage: players:import-photos -- <photos folder> [--apply]",
    );
  }

  const lines = await importPlayerPhotos(dir, { apply });
  for (const line of lines) {
    if (line.result === "import") {
      const target = line.key ?? "(dry run)";
      console.log(
        `import ${line.file} → ${line.playerId} ${line.name} ${line.width}×${line.height} ${target}`,
      );
    } else {
      console.log(`${line.result.padEnd(6)} ${line.file}: ${line.reason}`);
    }
  }
  const count = (result: string) =>
    lines.filter((line) => line.result === result).length;
  console.log(
    `${apply ? "Imported" : "Would import"} ${count("import")}, skipped ${count("skip")}, failed ${count("fail")}.`,
  );
  if (!apply) {
    console.log("Dry run. Pass --apply to write.");
  }
}

main()
  .then(async () => {
    await (await getMongoClient()).close();
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
