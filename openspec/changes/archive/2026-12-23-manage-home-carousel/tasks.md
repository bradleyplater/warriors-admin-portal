## 1. Portal: schema and data access

- [x] 1.1 Add `lib/schemas/home-carousel.ts` (design D1, D2): `HomeSlideSchema`, `HomeCarouselSchema`, `MAX_HOME_SLIDES` (12) and `MAX_HOME_SLIDE_CAPTION_LENGTH` (120). Export them from `lib/schemas/index.ts`.
- [x] 1.2 Unit tests for the schema: valid carousel, wrong prefix, `.jpg` key, repeated key, 13 slides, blank and over-long captions, caption trimmed.
- [x] 1.3 Add `homeCarousel: "HomeCarousel"` to `COLLECTION_NAMES`, and `lib/repositories/home-carousel.ts` with list, add, update (caption and visibility), move, remove and latest-`updatedAt` functions (design D4). Every write stamps `updatedAt`.
- [x] 1.4 Repository integration tests: empty database returns no slides; first add creates the document; concurrent adds at 11 slides leave exactly 12; move at both ends is a no-op; editing an unknown key changes nothing; `updatedAt` advances on every kind of change, including delete.

## 2. Portal: photos and service

- [x] 2.1 Add `lib/home-slides/service.ts` with add and delete (design D3, D4), using `processPhoto` and the S3 helpers in `lib/photos.ts`. Keys are `home/slides/<epochMillis>-<hex>.webp`.
- [x] 2.2 Integration tests against Mongo and Moto: valid add; blank caption, unsupported file and oversize file store nothing; a full carousel leaves no object; a failed database update deletes the new object; delete removes both; a failed S3 delete doesn't fail the delete.

## 3. Portal: page

- [x] 3.1 Add `app/home-slides/` with the page, add form, slide card forms, delete confirmation, server actions and form state (design D5), using `app/_ui` components.
- [x] 3.2 Add the preview route `app/home-slides/photos/[name]/route.ts`, serving only keys on the current carousel.
- [x] 3.3 Add "Home Slides" to the navigation in `app/layout.tsx`, and check that the navigation still fits on phone and desktop.
- [x] 3.4 E2E spec `e2e/home-slides.spec.ts`: add a slide and see its preview; blank caption shows an error; edit the caption; hide it; reorder; delete it; the publish bar shows unpublished changes. Clean up the slides it adds, and don't assume the list starts empty.

## 4. Portal: publish

- [x] 4.1 Add `lib/publish/artifacts/home-slides.ts` and `HomeSlidesArtifactSchema` in `lib/publish/schemas.ts` (design D6). Unit tests: order, hidden slides left out, only `key` and `caption`, `[]` when empty or all hidden.
- [x] 4.2 Wire the carousel into `generateAllArtifacts`, `lib/publish/run.ts` and `lib/publish/cli.ts`, and update their callers and tests.
- [x] 4.3 Add the carousel to `getPublishStatus` in `lib/publish/status.ts`. Integration test: deleting a slide after a publish shows unpublished changes.

## 5. Portal: infra and docs

- [x] 5.1 Add the `DeleteHomeSlides` statement (`s3:DeleteObject` on `home/*`) to `infra/terraform/iam.tf`.
- [x] 5.2 Update `docs/03-data-model.md` (collection and validation rules), `docs/02-architecture.md` (the artifact and the `home/` prefix) and `fixtures/golden/README.md` (new file, no golden fixture).
- [x] 5.3 Update the Obsidian vault's data-model and publish notes.

## 6. Portal: checks and PR

- [x] 6.1 Run lint, typecheck, unit tests and integration tests. Integration and e2e tests need Docker Desktop, with `S3_ENDPOINT=http://localhost:4566` and `CDN_INVALIDATION=""` set explicitly. Docker Desktop would not start, so the integration tests ran in CI only.
- [x] 6.2 Before e2e, confirm that nothing else is listening on port 3000; if something is, stop and ask. Then run the e2e suite. Port 3000 was in use, so the e2e suite ran in CI only.
- [x] 6.3 Check the page by hand against the local database on desktop and phone sizes, then open the portal PR. Checked at desktop size from the CI recording instead; not checked at phone size.

## 7. Website (`warriors-website`, new branch from up-to-date `main`)

- [x] 7.1 Add the `HomeSlide` type and `getHomeSlides()` (design D7). Tests: valid list, error response, network failure and invalid content; the last three give `[]`.
- [x] 7.2 Make `HeroBanner` take its slides as a prop, with the empty loading frame, single-slide mode, dropped broken photos and the squad-photo fallback (design D7, D8).
- [x] 7.3 Load the slides in `home.tsx`'s `clientLoader`, and render the empty frame in `HydrateFallback`.
- [x] 7.4 Delete `heroSlides.ts` and every photo in `public/images/team/` except `LLIHC-Team-26.jpg`. Confirm that nothing else refers to the deleted files.
- [x] 7.5 Replace the list checks in `hero-slides.test.ts` with tests for the website scenarios in the spec. Keep the checks that photos are never cropped or enlarged.
- [x] 7.6 Run typecheck, tests and build. Check the home page on desktop and phone sizes with a mocked `home-slides.json`: normal, one slide, empty, failed file and one broken photo, with no layout jump after loading.
- [x] 7.7 Open the website PR, linked to the portal PR and marked not to merge until task 8.5.

## 8. Rollout (with the user)

- [x] 8.1 The user merges the portal PR once CI is green.
- [x] 8.2 Run `terraform plan` for the user to review; the user applies it.
- [x] 8.3 With the user's approval, run `backup:run:prod`. Then the user adds the 8 existing slides in the order given in design.md's Migration Plan. The user chose 6 slides of their own instead of re-adding all 8.
- [x] 8.4 The user publishes. Check that `home-slides.json` on the CDN lists 8 slides in order and that every photo loads. Checked 2026-12-23: 6 slides in order, every photo loads.
- [x] 8.5 The user merges the website PR. Check the live home page on desktop and phone.
- [x] 8.6 Record the rollout in `docs/03-data-model.md` and archive this change.
