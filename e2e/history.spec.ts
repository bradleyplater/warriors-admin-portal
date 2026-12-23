import { existsSync } from "node:fs";
import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";
import {
  createGame,
  createSeason,
  deleteGame,
  DuplicateSeasonError,
  getTheTeam,
} from "@/lib/repositories";
import { getDb } from "@/lib/mongodb";
import type { History } from "@/lib/schemas";

// Shares the app's MONGODB_URI, like awards.spec.ts, so the test can set up
// and clean away its own season directly.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
} else if (existsSync(".env.example")) {
  process.loadEnvFile(".env.example");
}

// There is one timeline per database, so these tests run in order in a
// season of their own and don't assume the timeline starts empty.
test.describe.configure({ mode: "serial" });

const SEASON_ID = "SSN3637";
let gameId = "";

async function removeTestData() {
  const db = await getDb();
  // The timeline first: an event whose game is gone would stop a publish
  // another spec runs meanwhile.
  await db
    .collection<History>("History")
    .updateOne(
      { _id: "HISTORY" },
      { $pull: { seasons: { seasonId: SEASON_ID } } },
    );
  if (gameId) await deleteGame(gameId).catch(() => undefined);
  await db.collection<{ _id: string }>("Seasons").deleteOne({ _id: SEASON_ID });
}

test.beforeAll(async () => {
  await removeTestData();
  await createSeason({ name: "36/37" }).catch((error: unknown) => {
    if (!(error instanceof DuplicateSeasonError)) throw error;
  });
  gameId = (
    await createGame({
      date: new Date("2036-11-01T19:00:00Z"),
      seasonId: SEASON_ID,
      type: "CHALLENGE",
      location: "HOME",
      team: {
        id: (await getTheTeam())!._id,
        roster: [{ playerId: "PLR100001" }],
        goals: [1, 2].map((minute) => ({
          scoredBy: "PLR100001",
          minute,
          second: 0,
          type: "EVEN" as const,
        })),
        penalties: [],
      },
      opponentTeam: { opponentId: "OPN100001", goals: [], penalties: [] },
    })
  )._id;
});

test.afterAll(removeTestData);

const events = (page: Page) => page.getByTestId("history-event");

test.describe("history", () => {
  test("add a season to the timeline", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await expect(page).toHaveURL(/\/history$/);

    await page
      .getByLabel("Season", { exact: true })
      .selectOption({ label: "36/37" });
    await page.getByRole("button", { name: "Add season" }).click();
    await expect(page).toHaveURL(`/history/${SEASON_ID}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "History 36/37",
    );
    await expect(page.getByTestId("history-automatic")).toContainText(
      "P 1 · W 1 · D 0 · L 0",
    );

    await page.goto("/history");
    await expect(
      page.getByTestId("history-season").filter({ hasText: "36/37" }),
    ).toContainText("Hidden");
    // Not offered again.
    await expect(page.locator("option", { hasText: "36/37" })).toHaveCount(0);
  });

  test("add events of both kinds, newest first", async ({ page }) => {
    await page.goto(`/history/${SEASON_ID}`);
    await page.getByRole("link", { name: "Add event" }).click();
    await page
      .getByLabel("Game", { exact: true })
      .selectOption({ value: gameId });
    // A refused save keeps what was chosen and typed.
    await page.getByLabel("Text (optional)").fill("A fine evening.");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page.getByText("Title is required")).toBeVisible();
    await expect(page.getByLabel("Text (optional)")).toHaveValue(
      "A fine evening.",
    );
    await expect(page.getByLabel("Game", { exact: true })).toHaveValue(gameId);
    await page.getByLabel("Title", { exact: true }).fill("Two at home");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page).toHaveURL(`/history/${SEASON_ID}`);
    await expect(events(page)).toHaveCount(1);
    await expect(events(page).first()).toContainText("1 Nov 2036");
    await expect(events(page).first()).toContainText("2 — 0");

    await page.getByRole("link", { name: "Add event" }).click();
    await page.getByLabel(/^Something else/).check();
    await page.getByLabel("Title", { exact: true }).fill("Champions");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page.getByText("Date is required")).toBeVisible();
    await page.getByLabel("Date", { exact: true }).fill("2037-04-30");
    await page.getByLabel("Show instead (optional)").fill("2037");
    await page.getByRole("button", { name: "Add event" }).click();

    await expect(events(page)).toHaveCount(2);
    await expect(events(page).nth(0)).toContainText("Champions");
    await expect(events(page).nth(0)).toContainText("Shown as “2037”");
    await expect(events(page).nth(1)).toContainText("Two at home");
  });

  test("edit and delete events", async ({ page }) => {
    await page.goto(`/history/${SEASON_ID}`);
    await page.getByRole("link", { name: "Edit Champions" }).click();
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
      "2037-04-30",
    );
    await page.getByLabel("Date", { exact: true }).fill("2036-09-17");
    await page.getByLabel("Title", { exact: true }).fill("Constitution");
    await page.getByRole("button", { name: "Save event" }).click();

    // Now the older of the two.
    await expect(events(page).nth(0)).toContainText("Two at home");
    await expect(events(page).nth(1)).toContainText("Constitution");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete Constitution" }).click();
    await expect(events(page)).toHaveCount(1);
    await expect(page.getByTestId("publish-status")).toHaveAttribute(
      "data-state",
      "unpublished",
    );
  });

  test("fill in and show the season", async ({ page }) => {
    await page.goto(`/history/${SEASON_ID}`);
    await page.getByLabel("Headline").fill("Champions");
    await page
      .getByLabel("Captain", { exact: true })
      .selectOption({ value: "PLR100001" });
    await page.getByLabel("Alternate 1").selectOption({ value: "PLR100001" });
    await page.getByRole("button", { name: "Save season" }).click();
    await expect(
      page.getByText("The captain can't also be an alternate"),
    ).toBeVisible();
    await expect(page.getByLabel("Headline")).toHaveValue("Champions");

    await page.getByLabel("Alternate 1").selectOption({ value: "PLR100002" });
    await page.getByLabel("Coach", { exact: true }).fill("Test Coach");
    await page.getByLabel("Show on website").check();
    await page.getByRole("button", { name: "Save season" }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Captain", { exact: true })).toHaveValue(
      "PLR100001",
    );
    await expect(page.getByLabel("Alternate 1")).toHaveValue("PLR100002");
    await expect(page.getByLabel("Show on website")).toBeChecked();
    await page.goto("/history");
    const row = page.getByTestId("history-season").filter({ hasText: "36/37" });
    await expect(row).toContainText("Champions");
    await expect(row).toContainText("Shown");
  });

  test("add and delete the season's photo", async ({ page }) => {
    const buffer = await sharp({
      create: { width: 900, height: 600, channels: 3, background: "#357" },
    })
      .jpeg()
      .toBuffer();
    await page.goto(`/history/${SEASON_ID}`);
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "season.jpg", mimeType: "image/jpeg", buffer });
    await page.getByRole("button", { name: "Add photo" }).click();
    await expect(page.getByText("Description is required")).toBeVisible();

    // The chosen file is still there after the refused save.
    await page.getByLabel("Description").fill("The captains");
    await page.getByRole("button", { name: "Add photo" }).click();
    const image = page.getByRole("img", { name: "The captains" });
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(900);

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete photo" }).click();
    await expect(page.getByTestId("history-photo")).toHaveCount(0);
  });
});
