## 1. Portal: schema and data access

- [x] 1.1 Add `lib/schemas/history.ts` (design D1) with its limits, and export it from `lib/schemas/index.ts`. Unit tests cover each rule in the spec's "History document" and "Event date source" requirements.
- [x] 1.2 Add `history: "History"` to `COLLECTION_NAMES`, and `lib/repositories/history.ts` (design D4): read; save intro; add season; save season details; add, update and delete event; set photos; latest `updatedAt`.
- [x] 1.3 Integration tests: empty database; first save creates the document; two concurrent event edits both survive; the 21st event is refused; unknown season or event changes nothing; every write, including a delete, advances `updatedAt`; leadership and events refuse unknown players and games.

## 2. Portal: photos

- [x] 2.1 Add `lib/history/service.ts` for intro and season photos (design D4), using `processPhoto` and the shared S3 helpers.
- [x] 2.2 Integration tests against Mongo and Moto: add, replace, remove; missing alt text and unsupported files store nothing; a failed database update deletes the new object; a failed S3 delete doesn't fail the action.

## 3. Portal: pages

- [x] 3.1 Add `/history` with the intro form, main photo, season list and "Add season" (design D5).
- [x] 3.2 Add `/history/[seasonId]` with headline and visibility, leadership, photo, read-only record and MVPs, and the events table.
- [x] 3.3 Add the event form at `events/new` and `events/[eventId]`, with the "About a game" and "Something else" choices, and the delete confirmation. Rejected forms keep what was typed.
- [x] 3.4 Add the photo preview route, serving only keys in the document.
- [x] 3.5 Add "History" to the navigation in `app/layout.tsx`, and check it fits on phone and desktop.
- [x] 3.6 E2E spec `e2e/history.spec.ts`: add a season; add one event of each kind and see them in order; edit and delete one; show the season; the publish bar shows unpublished changes. It cleans up its events and doesn't assume an empty timeline.

## 4. Portal: publish

- [x] 4.1 Add `lib/publish/artifacts/history.ts` and `HistoryArtifactSchema` (design D6), reusing the functions behind `team.json`, `results.json` and `awards.json`. Unit tests cover every scenario in the spec's "Publish history.json" requirement, and that records and scores equal the other two artifacts' for the same data.
- [x] 4.2 Wire it into `generateAllArtifacts`, `run.ts`, `cli.ts` and `getPublishStatus`, and update their tests.

## 5. Portal: infra and docs

- [x] 5.1 Add the `DeleteHistoryPhotos` statement to `infra/terraform/iam.tf`.
- [x] 5.2 Update `docs/02-architecture.md`, `docs/03-data-model.md`, `fixtures/golden/README.md` and the Obsidian vault.

## 6. Portal: checks and PR

- [ ] 6.1 Run lint, typecheck, unit, integration and e2e tests. Integration and e2e need Docker Desktop, `S3_ENDPOINT=http://localhost:4566`, `CDN_INVALIDATION=""`, and port 3000 free; if something else is using it, stop and ask. *2026-12-23: lint, typecheck, 590 unit tests and the build pass. Docker would not start, so the history and publish integration tests and `e2e/history.spec.ts` have only passed against a file-backed stand-in for Mongo and S3. The full suites still need to pass in CI.*
- [ ] 6.2 Check the pages by hand against the local database at desktop and phone sizes, then open the portal PR. *Pages checked at 1280px and 390px against the stand-in; PR not opened yet.*

## 7. Website (`warriors-website`, new branch from up-to-date `main`)

- [ ] 7.1 Add the `history.json` types and `getHistory()`.
- [ ] 7.2 Add the `/history` route, its CSS and helper (design D7), with unit tests for date and label formatting, omitted fields, and links.
- [ ] 7.3 Add "History" to `NavBar` between Awards and Live, tighten the link padding between 861px and 1100px, and add the page to `public/sitemap.xml`.
- [ ] 7.4 Run typecheck, tests and build. With a mocked `history.json` holding the design's content, compare with the design at 1440px, and check 1024px and 390px, both kits, season links and a direct `#s2425` link, a season with gaps, and an empty timeline.
- [ ] 7.5 Open the website PR, linked to the portal PR and marked not to merge until task 8.5.

## 8. Rollout (with the user)

- [ ] 8.1 The user merges the portal PR once CI is green.
- [ ] 8.2 Run `terraform plan` for the user to review; the user applies it.
- [ ] 8.3 With the user's approval, run `backup:run:prod`. Then the user settles the facts in design.md's "Design content to check" and enters the content.
- [ ] 8.4 The user publishes. Check that `history.json` on the CDN matches what was entered and that every photo loads.
- [ ] 8.5 The user merges the website PR. Check the live page on desktop and phone, in both kits.
- [ ] 8.6 Record the rollout in `docs/03-data-model.md` and archive this change.
