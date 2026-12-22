import sharp from "sharp";
import { expect, test, type Locator, type Page } from "@playwright/test";

// There is one carousel per database, so these tests run in order, find
// their own slides by caption, and delete them afterwards rather than
// assuming the list starts empty.
test.describe.configure({ mode: "serial" });

const RUN = Date.now();
const FIRST = `E2E first ${RUN}`;
const SECOND = `E2E second ${RUN}`;
const EDITED = `E2E edited ${RUN}`;

async function photo(red: number) {
  const buffer = await sharp({
    create: {
      width: 900,
      height: 600,
      channels: 3,
      background: { r: red, g: 80, b: 120 },
    },
  })
    .jpeg()
    .toBuffer();
  return { name: "slide.jpg", mimeType: "image/jpeg", buffer };
}

const addForm = (page: Page) =>
  page.locator("form").filter({ has: page.getByRole("button", { name: "Add slide" }) });

// The preview's alt text is the stored caption.
const slide = (page: Page, caption: string): Locator =>
  page
    .getByTestId("home-slide")
    .filter({ has: page.getByRole("img", { name: caption, exact: true }) });

async function addSlide(page: Page, caption: string, red: number) {
  const form = addForm(page);
  await form.getByLabel("Photo").setInputFiles(await photo(red));
  await form.getByLabel("Caption").fill(caption);
  await form.getByRole("button", { name: "Add slide" }).click();
  await expect(slide(page, caption)).toBeVisible();
}

async function removeSlide(page: Page, caption: string) {
  page.once("dialog", (dialog) => dialog.accept());
  await slide(page, caption).getByRole("button", { name: /^Delete/ }).click();
  await expect(slide(page, caption)).toHaveCount(0);
}

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/home-slides");
  for (const caption of [FIRST, SECOND, EDITED]) {
    if ((await slide(page, caption).count()) > 0) await removeSlide(page, caption);
  }
  await page.close();
});

test("add, edit, hide, reorder and delete home slides", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Home Slides" }).click();
  await expect(page).toHaveURL(/\/home-slides$/);

  await addSlide(page, FIRST, 200);
  await addSlide(page, SECOND, 40);

  // The preview actually loads through the read-through route.
  const image = slide(page, FIRST).getByRole("img");
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(900);

  // New slides go last, so the second one has nothing after it.
  await expect(
    slide(page, SECOND).getByRole("button", { name: /Later/ }),
  ).toHaveCount(0);
  await slide(page, SECOND).getByRole("button", { name: /Earlier/ }).click();
  await expect(
    slide(page, FIRST).getByRole("button", { name: /Later/ }),
  ).toHaveCount(0);
  await expect(page.getByTestId("home-slide").last()).toContainText("Slide");

  const first = slide(page, FIRST);
  await first.getByLabel("Caption").fill(EDITED);
  await first.getByLabel("Show on website").uncheck();
  await first.getByRole("button", { name: /^Save/ }).click();
  const edited = slide(page, EDITED);
  await expect(edited.getByText("Hidden", { exact: true })).toBeVisible();
  await expect(edited.getByLabel("Show on website")).not.toBeChecked();

  await page.reload();
  await expect(edited.getByLabel("Caption")).toHaveValue(EDITED);
  await expect(edited.getByLabel("Show on website")).not.toBeChecked();

  await expect(page.getByTestId("publish-status")).toHaveAttribute(
    "data-state",
    "unpublished",
  );

  await removeSlide(page, EDITED);
  await expect(slide(page, SECOND)).toBeVisible();
  await removeSlide(page, SECOND);
});

test("a slide needs a photo and a caption", async ({ page }) => {
  await page.goto("/home-slides");
  const before = await page.getByTestId("home-slide").count();
  const form = addForm(page);

  await form.getByRole("button", { name: "Add slide" }).click();
  await expect(form.getByText("Choose a photo to upload")).toBeVisible();
  await expect(form.getByText("Caption is required")).toBeVisible();
  await expect(page.getByTestId("home-slide")).toHaveCount(before);
});
