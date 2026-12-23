## Context

The design is a static mockup: a hero (heading, intro, photo, season chips), then one block per season with three columns: season, headline and record; dated events; leadership. Two photos are shown in black and white.

Much of its content already exists in the portal: every game, each season's record (`deriveTeamSeasonStats`, published in `team.json`) and the MVPs (Awards). When the mockup was compared with the published data on 2026-12-23, several typed facts disagreed (see "Design content to check").

The home carousel (`manage-home-carousel`) set the pattern this follows: one document, processed photos in S3, a published JSON file, and the website PR merged last.

The admin approved these choices before this proposal:
- Game events are picked from the portal's games, so their date and score come from the game.
- Season records are worked out from all games.
- Captain and alternates are picked from players; coach, assistant coach and manager are typed; MVPs come from Awards.
- The admin enters the first content by hand.

## Goals / Non-Goals

**Goals:**
- Add or change a timeline event without a code change.
- The History page can't contradict Results, Team Stats or Awards.
- Match the design in both kits, on desktop and phone.

**Non-Goals:**
- Upcoming games, per-event photos, photo galleries, cropping tools.
- An import script.
- Fixing game data.

## Decisions

### D1. One document holds the whole page
A new collection, `History`, holds a single document:

```ts
{
  _id: "HISTORY",
  intro: {
    heading?: string,                  // ≤ 80
    text?: string,                     // ≤ 400
    photo?: { key: string, alt: string }
  },
  seasons: [{
    seasonId: string,                  // → Seasons, unique in the list
    visible: boolean,                  // false until ticked
    headline?: string,                 // ≤ 60, "Unbeaten in the Lamp Lighters"
    captainId?: string,                // → Player
    alternateIds: string[],            // → Player, at most 3, none repeated or also captain
    coach?: string, assistantCoach?: string, manager?: string,   // ≤ 80 each
    photo?: { key: string, alt: string, caption?: string },
    events: [{                         // at most 20
      _id: string,                     // "HEV######"
      title: string,                   // ≤ 80
      text?: string,                   // ≤ 300
      gameId?: string,                 // → Game; exactly one of gameId and date
      date?: string,                   // "YYYY-MM-DD"
      dateLabel?: string,              // ≤ 12, typed-date events only: "2025", "Season"
      featured: boolean                // larger title, as "Tier 2 champions" in the design
    }]
  }],
  createdAt: Date, updatedAt: Date
}
```

As with the carousel, one document means that deleting an event still bumps `updatedAt`, so it shows as an unpublished change. The data is tiny (five seasons, about 18 events). The first save creates the document.

Rejected: a document per event, which has the known gap that a delete leaves no trace; and adding fields to `Seasons`, which would mix editorial text into a collection every other artifact depends on.

### D2. Events sort themselves
Events show newest first, by the game's date and time or the typed date. There are no move buttons.

Some events have no exact day ("2025", "Season"). They still need a date, which places them, and `dateLabel` is what's shown instead.

### D3. Game events store only the game's id
Date, opponent, home/away and score are read from the game whenever the page or the published file is built. Correcting a game corrects the timeline at the next publish.

The event form lists only that season's games. The website starts the text with the opponent and venue ("Blackburn Renegades, home."), so the admin types only what comes after.

A missing game or player makes the publish fail with a clear message, as `results.json` already does for a missing opponent. The portal has no way to delete either, so this only guards against changes made directly in the database.

### D4. Repository and service
`lib/repositories/history.ts` has one internal function that reads the document, applies a change, validates the whole result and writes it only if `updatedAt` is still what was read, with one retry. Every edit goes through it. Events are named by `_id` and seasons by `seasonId`, never by position.

`lib/history/service.ts` handles photos with the shared `processPhoto` (2400×1350, WebP, metadata stripped). Keys are `history/intro/<epochMillis>-<hex>.webp` and `history/<seasonId>/<epochMillis>-<hex>.webp`. On replace, the new object is stored and recorded before the old one is deleted. Alt text is required with a photo.

### D5. Portal pages
- **`/history`**: a form for the heading and intro, the main photo, and the list of seasons with headline, event count and a "Hidden" badge. "Add season" offers seasons that aren't on the timeline yet.
- **`/history/[seasonId]`**: headline and "Show on website"; leadership; photo; and a table of events with Edit and Delete (which asks for confirmation). It shows the calculated record and MVPs as read-only, so the admin can see what will appear.
- **`/history/[seasonId]/events/new`** and **`/events/[eventId]`**: the event form. "About a game" shows the game list; "Something else" shows date and date label.
- Photo previews are served through the portal, and only for keys in the document.

A season can be hidden but not removed, so its events can't be lost in one click.

### D6. `history.json` is complete on its own
```json
{
  "intro": { "heading": "From 1 — 5 to 15 — 1", "text": "…", "photo": { "key": "…", "alt": "…" } },
  "seasons": [{
    "season": "25/26",
    "headline": "Unbeaten in the Lamp Lighters",
    "inProgress": false,
    "record": { "games": 25, "wins": 18, "draws": 2, "losses": 5 },
    "captain": { "playerId": "PLR030348", "name": "Josh Turner" },
    "alternates": [{ "playerId": "PLR502819", "name": "Bradley Plater" }],
    "staff": [{ "role": "Coach", "name": "Ivo Kairiss" }],
    "mvps": [{ "competition": "LLIHC", "playerId": "…", "name": "Vincent Graziano" }],
    "photo": { "key": "…", "alt": "…", "caption": "…" },
    "events": [{
      "date": "2026-06-13",
      "title": "Seven cup games, no defeats",
      "text": "Five wins and two draws in the Lamp Lighters Ice Hockey Cup.",
      "featured": false,
      "game": { "id": "2026-06-13T…Z", "opponent": "Blackburn Renegades", "location": "HOME", "warriorsScore": 5, "opponentScore": 4 }
    }]
  }]
}
```

- Seasons are newest first. Hidden seasons are left out completely.
- `record` uses the same function as `team.json`, and scores the same one as `results.json`. `inProgress` is true for the active season and adds "so far" to its record.
- `mvps` lists MVP winners only from an **announced** awards evening, so the page can't give a winner away early.
- `game.id` is the game's date in the form `results.json` uses, because that's how the website addresses game reports.
- Blank fields are omitted, and the website leaves those rows out. The design's "[Coach 23/24]" placeholders never appear.

Building this at publish time means the History page loads one small file instead of results (450 KB), players, awards and seasons.

### D7. Website page
- Follows the design's layout, using the site's existing tokens and type classes. The export's CSS, scripts and design-system copy are not added to the repo.
- The site's header is sticky and the design's isn't, so the sticky season column and the season chips' jump targets are offset by the header's height.
- Game events link to `/results/<id>`. Captain, alternates and MVPs link to player pages.
- Photos are made black and white with CSS; the stored photo keeps its colour. The hero photo fills its frame and may be cropped at the edges, as in the design. The season photo keeps its own shape, so heads aren't cut off.
- Only sections with content are shown. With no visible seasons, the page says the history is being written.
- `/history` is pre-rendered like the other fixed pages, with a fixed title and description.
- One more link makes the navigation wrap onto a second row at about 1024px wide (measured on the live site; 1100px and up is fine, and 960px and below already wraps). Link padding is reduced between 861px and 1100px.

### D8. IAM
A `DeleteHistoryPhotos` statement allows `s3:DeleteObject` on `history/*`, scoped like the other photo prefixes.

## Risks / Trade-offs

- **[Text that quotes facts can still go stale]** Scores and dates can't be wrong, but prose such as "the biggest win on record" can. → Accepted; the admin edits the text.
- **[Records differ from the design]** They count every game in the portal. → Approved by the admin.
- **[Website merged before content exists]** The page would be nearly empty. → The website PR merges last.
- **[E2E shares one document]** → The spec restores what it changes and doesn't assume an empty timeline.
- **[IAM not applied]** Replaced photos would be left behind in S3, harmlessly. → Apply before using the page in production.

## Migration Plan

1. Merge the portal PR with CI green.
2. The admin reviews and applies the Terraform IAM change.
3. Back up the production database.
4. The admin settles the facts below, then enters the content and ticks "Show on website" for each finished season.
5. Publish, and check `history.json` and its photos on the CDN.
6. Merge the website PR, then check the live page on desktop and phone in both kits.

**Rollback:** before step 6 nothing on the live website uses this. After it, revert the website PR. The collection and photos can stay.

## Design content to check

Compared with the published data on 2026-12-23. For each, either the text changes or, if the portal is wrong, the game does.

| Season | Design | Portal |
|---|---|---|
| 25/26 | "The first four [derbies] on record had all gone the other way" | The first six were lost |
| 23/24 | 19–1 v Cleveland Comets on 20 Jul | 7 Jul 2024 |
| 23/24 | "Goalless in Coventry", 0–0, 20 Apr | 7–4 win |
| 23/24 | "First cup win" v RAF Ice Hockey, 3 Feb | Same 6–2 score, v Cosford Stars, recorded as a challenge game |
| 23/24 | "First cup game" v Shropshire Huskies, 30 Dec | Score matches, recorded as a challenge game |
| 22/23 | "First home win", 6–5 v Milton Keynes Ice Breakers, 4 Jun | 5–5 draw; the first home win is 3–2 v Nottingham Cyclones, 2 Jul 2023 |
| 22/23 | First win was "the ninth game" | The eighth |

The portal has no record of these, so they couldn't be checked: the Tier 2 championship, fourth place in the Bottom Of The Barrel Cup, the constitution, and the names of the coaches and managers. The captain for 22/23, and the coach and manager for 22/23 to 24/25, are blank in the design.

## Open Questions

None that block building. The facts above are needed by step 4.
