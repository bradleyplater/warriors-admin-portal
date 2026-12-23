# 02 — Architecture

## Overview

One Next.js (App Router) full-stack application. The server talks directly to MongoDB. There is no separate API service and no separate export service.

```
┌─────────────────────────────────────────────────────────┐
│                  Warriors Admin Portal                   │
│                     (Next.js app)                        │
│                                                          │
│  UI (React server + client components)                  │
│    │                                                     │
│  Server Actions / Route Handlers                         │
│    │                                                     │
│  Service layer                                           │
│    ├── players / games / seasons services                │
│    ├── stats engine  (derives all aggregates from Game)  │
│    └── publish service (JSON generation + S3 upload)     │
│    │                                                     │
│  Repository layer (MongoDB driver)                       │
└────────┬──────────────────────────────┬─────────────────┘
         │                              │
   MongoDB (HockeyTracker)        S3 bucket / CDN
   source of truth                published JSON
                                        │
                                  Public website
                                  (reads JSON, unchanged
                                   apart from base URL)
```

## Key principles

1. **Single source of truth.** Aggregate stats are never stored as editable data. The stats engine derives them from `Game` documents on demand (and materialises them into the published JSON at publish time).
2. **Explicit publish.** Nothing reaches the website until the Publish button is pressed. The portal is free to hold half-entered games safely.
3. **Host-agnostic.** No hosting decision has been made. The app must run identically on Vercel, a VPS, or Docker — achieved by keeping all environment specifics in env vars and providing a production `Dockerfile` alongside standard `next build` output.

## Stack choices

| Concern | Choice | Rationale |
|---|---|---|
| Framework | Next.js 15+, App Router, TypeScript | Full-stack in one app per the PRD |
| DB access | Official `mongodb` driver | The schema uses custom string `_id`s (`PLR…`, `GME…`) and embedded documents that map poorly to Mongoose defaults; the driver plus explicit schemas is simpler and more predictable |
| Validation | Zod schemas shared between client and server | One definition of every entity and enum; forms and API validate identically |
| Forms/UI | React Hook Form + a component library (e.g. shadcn/ui) | Fast to build consistent CRUD screens |
| S3 | AWS SDK v3 (`@aws-sdk/client-s3`) | Standard; also works against Moto locally |
| E2E | Playwright | See [05 — Testing Strategy](05-testing-strategy.md) |

## Layers

- **UI** — pages under `app/players`, `app/games`, `app/seasons`, plus a publish status area in the shell. Server components read via services; mutations go through server actions.
- **Server actions / route handlers** — thin: validate input with Zod, call a service, return typed results.
- **Services** — all business rules live here (roster validation, goal/assist rules, bench penalties, derivation triggers). Pure TypeScript, unit-testable without HTTP or DB where possible.
- **Stats engine** — pure functions: `(games, players) → season aggregates`, `(game) → score & periods`. No I/O; heavily unit tested. Used by the UI (live display) and the publish service (materialised output).
- **Repositories** — the only layer that touches the MongoDB driver. One repository per collection.
- **Publish service** — generates every JSON artifact from current data, compares against the last published checksums, uploads to S3, records a `Publish` document (see [03 — Data Model](03-data-model.md)), and invalidates the CDN if configured.

## The publish pipeline

1. User presses **Publish**.
2. Publish service loads all data and runs the stats engine.
3. JSON artifacts are generated to match the golden-fixture shapes captured in Phase 0.
4. Artifacts are checksummed; unchanged files are skipped, changed files uploaded to S3.
5. A `Publishes` document records when, what changed, and the checksums.
6. CDN invalidation for changed paths (if a CDN is in front of the bucket).

**Steps 2–3, KAN-30:** `lib/publish/artifacts/` generates four of the six golden-fixture artifacts from current data — `players.json`, `roster-config.json`, `team.json`, `results.json`. `npm run publish:preview` (`lib/publish/cli.ts`) runs generation alone, writing to the git-ignored `artifacts/` directory with no upload — useful for reviewing output before steps 4–6 (KAN-31) exist. Since then add-opponents added `results.json`'s `logoImage` (the opponent logo's S3 key), and add-upcoming-games added a fifth artifact, `upcoming-games.json`, generated from the `UpcomingGame` collection: only games dated today or later (UK time), soonest first, each enriched with its opponent's current name and logo key, a 12-hour time, and the home rink ("Planet Ice Peterborough") or the typed venue as `location`. active-season added a sixth artifact, `seasons.json`: `{ activeSeason, seasons }`, which holds the active season's name and every season's name oldest first, including seasons with no games yet. The website uses it to pick its default season. `results.json` games with shootout goals also carry `score.shootout`: each side's SO goal count and the SO goals themselves, which sit outside the three periods. The field is omitted for games without a shootout. add-game-photos added `photos: [{ key, alt, caption? }]` to `results.json` games that have photos (omitted otherwise): the S3 keys of up to six processed WebP photos in display order, with alt text generated (`Photo 2 of 4 from Warriors v <opponent>, 12 Oct 2026`) when the admin left it blank. Photos are processed with `sharp` at upload time (`lib/game-photos.ts`) and stored under the bucket's `games/<gameId>/photos/` prefix, which the app's IAM user may delete from, like `opponents/`. add-player-photos added `photo` (the S3 key) to `players.json` entries for players with a photo: the same processing, shared in `lib/photos.ts`, fits player photos inside 1200×1200 and stores them under `players/<playerId>/`, also deletable by the IAM user. manage-home-carousel added `home-slides.json`: `[{ key, caption }]` for the visible slides of the website's home page carousel, in display order, `[]` when there are none. Slide photos get the same processing as game photos and are stored under `home/slides/`, with `home/` deletable by the IAM user. add-history-timeline added `history.json`: the intro and visible seasons of the website's History page, newest first, complete on its own so the page loads no other file. Season records, game events' dates, opponents and scores, and MVPs (once announced) are worked out at publish time with the same functions as `team.json`, `results.json` and `awards.json`. Its photos are stored under `history/intro/` and `history/<seasonId>/`, with `history/` deletable by the IAM user. `awards.json` (awards-evening ceremonies) is still **not generated** — no collection backs it yet. Since the shared dev seed data is fictional, generated output is verified for *shape* conformance against Zod schemas in `lib/publish/schemas.ts` (also validated against the golden fixture files themselves), not byte-for-byte fixture values — true byte parity is checked later, against real data, at the [migration plan](04-migration-plan.md)'s publish-parity step.

**Unpublished-changes indicator:** every write stamps `updatedAt` on the affected document. The indicator shows when `max(updatedAt across collections) > lastPublish.completedAt`. This is cheap (one indexed query per collection) and cannot false-negative.

## Configuration

All environment-specific values are env vars — switching from local Docker to production is exactly the connection-string swap the PRD asks for:

| Variable | Local (Docker) | Production |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/HockeyTracker` | Atlas/production connection string |
| `S3_ENDPOINT` | Moto `http://localhost:4566` | real AWS endpoint (unset = default) |
| `S3_BUCKET` | `warriors-local` | production bucket |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | `test` / `test` (Moto) | IAM credentials |
| `CDN_INVALIDATION` | disabled | CloudFront distribution ID (optional) |

## Auth seam (future)

MVP has no authentication (D4). To keep the later addition trivial:

- All mutations flow through server actions in one directory with a single shared `requireUser()` no-op guard — implementing auth later means implementing that one function (e.g. with NextAuth/Auth.js) and adding a login page.
- `middleware.ts` exists from day one with a pass-through matcher covering all portal routes.
- No data model changes will be needed: a `Users` collection can be added independently.

## Retired components

- **`ApiKeys` collection** — belongs to the old export system; unused by the portal and deleted at decommission time ([07 — Build Roadmap](07-build-roadmap.md), Phase 7).
- **Both existing admin services** — kept running in parallel (read-only ideally) until the parity checks in the migration plan pass, then switched off.
