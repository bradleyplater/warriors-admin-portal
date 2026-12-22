import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";

// Each test creates its own inactive, numberless player so it can't collide
// with seed shirt numbers or other specs. Names are unique per run.
test.describe.configure({ mode: "serial" });

async function jpeg(
  name: string,
  background: { r: number; g: number; b: number },
) {
  const buffer = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background },
  })
    .jpeg()
    .toBuffer();
  return { name, mimeType: "image/jpeg", buffer };
}

function uniqueSurname(): string {
  return `Photo${Date.now().toString(36)}`;
}

async function openEdit(page: Page, surname: string) {
  await page.goto("/players");
  const row = page.getByRole("row", { name: new RegExp(`Snapper ${surname}`) });
  await row.getByRole("link", { name: /^Edit / }).click();
  await expect(page).toHaveURL(/\/players\/PLR\d{6}\/edit$/);
}

async function fillNewPlayer(page: Page, surname: string) {
  await page.goto("/players/new");
  await page.getByLabel("First name").fill("Snapper");
  await page.getByLabel("Surname").fill(surname);
  await page.getByRole("checkbox", { name: "Defence" }).check();
  await page.getByRole("checkbox", { name: "Active" }).uncheck();
}

async function expectPhotoLoaded(page: Page) {
  const img = page.getByRole("img", { name: /^Snapper / });
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  return img.getAttribute("src");
}

test.describe("player photos", () => {
  test("create with a photo, replace it, then remove it", async ({ page }) => {
    const surname = uniqueSurname();
    await fillNewPlayer(page, surname);
    await page
      .getByLabel("Photo (optional)")
      .setInputFiles(await jpeg("first.jpg", { r: 200, g: 30, b: 30 }));
    await page.getByRole("button", { name: "Create player" }).click();
    await expect(page).toHaveURL(/\/players$/, { timeout: 30_000 });

    await openEdit(page, surname);
    const firstSrc = await expectPhotoLoaded(page);

    await page
      .getByLabel("Replace photo (optional)")
      .setInputFiles(await jpeg("second.jpg", { r: 30, g: 200, b: 30 }));
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/players$/, { timeout: 30_000 });

    await openEdit(page, surname);
    const secondSrc = await expectPhotoLoaded(page);
    expect(secondSrc).not.toBe(firstSrc);

    await page.getByRole("checkbox", { name: "Remove photo" }).check();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/players$/);

    await openEdit(page, surname);
    await expect(page.getByText("Current photo")).toHaveCount(0);
    await expect(page.getByLabel("Photo (optional)")).toBeVisible();

    await expect(page.getByTestId("publish-status")).toHaveAttribute(
      "data-state",
      "unpublished",
    );
  });

  test("an unsupported file shows an error on the photo field", async ({
    page,
  }) => {
    const surname = uniqueSurname();
    await fillNewPlayer(page, surname);
    await page.getByLabel("Photo (optional)").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a photo"),
    });
    await page.getByRole("button", { name: "Create player" }).click();

    await expect(page).toHaveURL(/\/players\/new$/);
    await expect(
      page.getByText("Photo must be a JPEG, PNG or WebP image").first(),
    ).toBeVisible();

    await page.goto("/players");
    await expect(page.getByText(`Snapper ${surname}`)).toHaveCount(0);
  });
});
