## Why

The club wants a History page on the website: a season-by-season timeline of its key moments and the people who led it (design: "1 Season by season"). New moments happen all year, so the admin needs to add and edit them from the portal, not through a code change.

## What Changes

**Portal**
- A new **History** page (`/history`, linked in the navigation) manages the page's heading, intro text and main photo, and lists the seasons on the timeline.
- Each season has its own page: a headline, the leadership (captain, alternates, coach, assistant coach, manager), an optional photo with a caption, its events, and a "Show on website" tick that starts unticked.
- Events can be added, edited and deleted. An event is either **about a game**, picked from that season's games, or **something else**, with a typed date. Events sort themselves, newest first.
- A new published file, `history.json`, holds everything the page needs. Scores, dates and opponents of game events, season records and MVPs are worked out from existing portal data on each publish, never typed.
- The app's AWS user gains permission to delete objects under `history/`.

**Website (sibling repo `warriors-website`)**
- A new `/history` page following the design, reading `history.json` and its photos from the CDN.
- "History" is added to the navigation, between Awards and Live, and to the sitemap.

**First content**
- The admin enters it through the new pages. There is no import script. `design.md` lists the design's content with the facts that disagree with the portal.

Out of scope:
- Upcoming games on the timeline. The design's "Next in the Lamp Lighters" row is left out because it goes stale; the Schedule page covers it.
- A photo per event, or more than one photo per season.
- Correcting existing game data. If the portal is wrong about a game, the admin fixes that game.
- The design's own header and footer. The website keeps its existing ones.
- The other four history designs whose styles are in the export's `history.css`.

## Capabilities

### New Capabilities
- `club-history`: managing the history timeline in the portal, storing its photos, publishing `history.json`, and how the website shows it.

### Modified Capabilities

None. As with `home-carousel`, the navigation link, schema and repository are specified inside `club-history`, because the open changes `add-upcoming-games` and `active-season` already modify the shared specs.

## Impact

- **Portal code:** new schema, repository, service, artifact generator and `app/history/` pages; additions to `lib/publish/` (`generate.ts`, `run.ts`, `cli.ts`, `status.ts`, `schemas.ts`), the collection names and the navigation in `app/layout.tsx`.
- **Data:** a new `History` collection holding one document. No existing data changes, so there is no migration. Backups already cover every collection.
- **Infra:** one IAM statement in `infra/terraform/iam.tf`, applied by the admin. No CDN change.
- **Website code:** a new route with its CSS and helper; additions to `app/routes.ts`, `app/data/client.ts`, `app/data/types.ts`, `NavBar` and `public/sitemap.xml`.
- **Dependencies:** none new in either repo.
- **Docs:** `docs/02-architecture.md`, `docs/03-data-model.md`, `fixtures/golden/README.md`, and the Obsidian vault.
