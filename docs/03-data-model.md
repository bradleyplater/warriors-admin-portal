# 03 — Data Model

MongoDB schema for database `HockeyTracker` — the target shape, which production has fully matched since the Step 6 cleanup (2026-09-26, [04 — Migration Plan](04-migration-plan.md)). The "Changes from today" tables below record what the migration changed from the old system's shape. Existing custom string IDs (`PLR######`, `GME######`, `SSN####`, `TM######`) are kept, and newer collections follow suit (`OPN######`, `PUB######`) — they are stable, human-scannable, and already referenced throughout the data. New IDs use the same scheme (prefix + 6 random digits, retry on collision).

All documents gain `createdAt` / `updatedAt` audit timestamps (used by the unpublished-changes indicator).

## Collections

### Seasons — gains `active` (active-season)

```ts
{
  _id: string,        // "SSN2526"
  name: string,       // "25/26"
  active?: boolean,   // the website's current season; absent = not active
  createdAt: Date, updatedAt: Date
}
```

The **active season** is the one flagged `active: true`, or, when none is flagged, the newest by id (`resolveActiveSeason` in `lib/derived/season-order.ts`). If several are ever flagged, the newest flagged one wins. "Set active" on `/seasons` flags the chosen season and unsets the flag on the rest, bumping `updatedAt` on each one it changes. It is published as `seasons.json` and drives the website's default season.

### Player — restructured

```ts
{
  _id: string,               // "PLR502819"
  firstName: string,
  surname: string,
  number?: number,           // 1–99; required when active, unique among active players; inactive players may have none
  positions: Position[],     // ≥1 of "Forward" | "Defence" | "Goaltender"
  active: boolean,
  nickname?: string,         // single value (D10)
  photo?: { key: string },   // add-player-photos: processed WebP, key "players/<_id>/photo-<epochMillis>.webp"
  teamId: string,            // "TM551420"
  createdAt: Date, updatedAt: Date
}
```

Changes from the old shape (applied by the migration):

| Old | Target | Why |
|---|---|---|
| `position: string` (8 inconsistent spellings) | `positions: Position[]` | D7 — PRD requires multi-position; current free text has already diverged ("Goalie / Defence", "Defence/Goaltender", …) |
| `teams: [{ teamId, number }]` | `teamId` + top-level `number` | D9 — one team exists; the array indirection only created a second place for numbers to live |
| `stats: [...]` per season | **removed** | D6 — computed from games (see Derived stats) |
| — | `active` | D8 — PRD requirement, backfilled by manual review |
| — | `photo` | PRD extra feature. Was `imagePath` (free text, never uploaded or published) until add-player-photos replaced it; prod had no `imagePath` values when checked on 2026-12-18 |

**Player photo (add-player-photos).** Uploaded from the player create/edit form and processed with `sharp` before storing: EXIF rotation applied, all metadata (GPS included) stripped, sRGB, scaled down to fit 1200×1200 without cropping or enlarging, WebP q90. The key sits under the player's own `players/<_id>/` prefix (the schema checks this), and every upload gets a fresh key, so the CDN never serves a stale photo; the old object is deleted only after the player points at the new one. `players.json` publishes the key as `photo`, omitted when there is none. The website crops it to its 4:5 slot. The website's 34 bundled photos were imported to prod on 2026-12-22 with a one-off script, since deleted (backup `backups/2026-12-22T11-31-02-511Z`).

### Team — slimmed to identity only

```ts
{
  _id: string,   // "TM551420"
  name: string,  // "Peterborough Warriors"
  createdAt: Date, updatedAt: Date
}
```

`players[]` (a full copy of every player's number and season stats) and `stats[]` (team season aggregates) were **removed** — both are derived. These two arrays are where the observed drift lived.

### Game — the source of truth (minor slimming)

```ts
{
  _id: string,              // "GME221248"
  date: Date,
  seasonId: string,         // → Seasons
  type: GameType,           // "CHALLENGE" | "BOTBC" | "LLIHC" | "NIHC" (NIHC read-only historical, D11)
  location: "HOME" | "AWAY",
  team: {
    id: string,             // → Team
    roster: [{ playerId: string }],          // per-game stats removed — derived
    goals: [{
      _id: string,          // "GOL######"
      scoredBy: string,     // playerId, must be in roster
      assist1?: string,     // playerId, in roster, ≠ scorer
      assist2?: string,     // playerId, in roster, ≠ scorer, ≠ assist1; only if assist1 set
      minute: number,       // cumulative game clock
      second: number,       // 0–59
      type: GoalType
    }],
    penalties: [{
      _id: string,          // "PEN######"
      offender: string,     // playerId in roster, or "BENCH"
      minute: number, second: number,
      type: PenaltyCode,
      duration: number      // minutes; the PIM contribution
    }]
  },
  opponentTeam: {
    opponentId: string,     // → Opponent ("OPN######"); the name is resolved at read/publish time
    goals: [{ _id: string /* "OGL######" */, scoredBy: string /* free-text name */, minute, second, type: GoalType }],
    penalties: [{ _id: string /* "OPP######" */, offender: string /* free-text name */, minute, second, type: PenaltyCode, duration: number }]
  },
  netminderPlayerId?: string,          // in roster
  manOfTheMatchPlayerId?: string,      // in roster — UI label "Player of the Game" (D13)
  warriorOfTheGamePlayerId?: string,   // in roster
  photos?: [{                          // add-game-photos — at most 6, array order = display order
    key: string,            // "games/<_id>/photos/<epochMillis>-<hex>.webp" — processed WebP in S3
    alt?: string,           // ≤ 250 chars; publish generates one when absent
    caption?: string        // ≤ 250 chars
  }],
  createdAt: Date, updatedAt: Date
}
```

Changes from the old shape (applied by the migration):

| Old | Target | Why |
|---|---|---|
| `team.roster[].stats {goals, assists, pims}` | removed | Derivable from the goals/penalties arrays in the same document |
| `team.roster[].teamId` | removed | Redundant with `team.id` |
| `score { team, opponent, periods[] }` | removed | D12 — fully derived (verified derivable from goal times) |
| `type: "challenge"` (mixed casing) | normalised enum | D11 |
| `opponentTeam.name` (free text, with typo variants) | `opponentTeam.opponentId` → Opponent | add-opponents — one canonical, logo-bearing opponent per club; backfilled from an agreed name mapping on 2026-09-27 (32 names → 31 opponents, 91 games; backup `backups/2026-09-27T08-57-49-275Z`) |

### Opponent — new (add-opponents)

```ts
{
  _id: string,             // "OPN######" (OPP is taken by embedded opponent penalties)
  name: string,            // unique, case-insensitively
  logo?: {
    key: string,           // S3 key "opponents/<id>/logo-<epochMillis>.<ext>" — never a URL
    contentType: "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp"
  },
  createdAt: Date, updatedAt: Date
}
```

The logo file lives in `S3_BUCKET` and is served by the CDN. The key's extension always matches `contentType`, which is also the object's S3 `Content-Type`. Every upload gets a fresh key, so replacing a logo never needs a CDN invalidation; the old object is deleted once the document points at the new one. The website never receives the opponents list: `results.json` is enriched at publish time with each game's opponent name and, when there is one, `logoImage` = the logo key. Since the website-s3-images change, the website renders crests from `<CDN>/<logoImage>` and shows initials when there is none. It no longer bundles its own `team-logos/` images, so a logo uploaded here is the only crest the site has.

### UpcomingGame — new (add-upcoming-games)

```ts
{
  _id: string,             // "UPG######"
  opponentId: string,      // → Opponent; name and logo resolved at read/publish time
  date: string,            // "YYYY-MM-DD", UK wall-clock — a string, not a Date, so no BST/GMT conversion
  time: string,            // "HH:mm", 24-hour, UK wall-clock
  location: "HOME" | "AWAY",
  venue?: string,          // required for AWAY, absent for HOME (the home rink is a publish-time constant)
  type: "CHALLENGE" | "LLIHC" | "BOTBC",
  createdAt: Date, updatedAt: Date
}
```

The scheduled fixture list, published as `upcoming-games.json`. Games dated before today stay in the collection (listed under Past on `/upcoming-games`) but are left out of the published file. Not linked to `Game`: the result is still entered as a new game once it's played.

### HomeCarousel — new (manage-home-carousel)

```ts
{
  _id: "HOME",             // exactly one document
  slides: [{               // at most 12, hidden ones included; array order = display order
    key: string,           // S3 key "home/slides/<epochMillis>-<hex>.webp"
    caption: string,       // 1–120 chars; also the photo's alt text on the website
    visible: boolean       // hidden slides stay here but aren't published
  }],
  createdAt: Date, updatedAt: Date
}
```

The website home page's photo carousel, managed at `/home-slides` and published as `home-slides.json`. All the slides share one document so that deleting one bumps `updatedAt` and shows as an unpublished change. The first added slide creates the document; until then the carousel is empty. Photos are processed like game photos. When no slide is visible, the website shows its bundled squad photo. Live since 2026-12-23: the admin added 6 slides by hand in place of the website's 8 built-in ones (backup `backups/2026-12-23T10-42-38-548Z`).

### History — new (add-history-timeline)

```ts
{
  _id: "HISTORY",          // exactly one document
  intro: {
    heading?: string,      // ≤ 80 chars
    text?: string,         // ≤ 400
    photo?: { key: string, alt: string }              // key "history/intro/<epochMillis>-<hex>.webp"
  },
  seasons: [{
    seasonId: string,      // → Seasons, once each
    visible: boolean,      // starts false; hidden seasons aren't published
    headline?: string,     // ≤ 60
    captainId?: string,    // → Player
    alternateIds: string[],                           // → Player, at most 3
    coach?: string, assistantCoach?: string, manager?: string,  // free text, ≤ 80
    photo?: { key: string, alt: string, caption?: string },     // key "history/<seasonId>/…"
    events: [{             // at most 20; stored in the order added, shown newest first
      _id: string,         // "HEV######"
      title: string,       // ≤ 80
      text?: string,       // ≤ 300
      gameId?: string,     // → Game; exactly one of gameId and date
      date?: string,       // "YYYY-MM-DD"
      dateLabel?: string,  // ≤ 12, typed dates only: shown instead of the date
      featured: boolean    // larger title
    }]
  }],
  createdAt: Date, updatedAt: Date
}
```

The website's History page, managed at `/history` and published as `history.json`. One document, so that deleting an event bumps `updatedAt` and shows as an unpublished change. A game event stores only the game's id: its date, opponent and score are read from the game, so correcting a game corrects the timeline at the next publish. Season records and MVPs are worked out the same way and never stored here. A visible season that refers to a missing game or player stops the publish with a message naming it.

### Publishes — new

```ts
{
  _id: string,             // "PUB######"
  startedAt: Date, completedAt: Date,
  artifacts: [{ path: string, checksum: string, changed: boolean }],
  status: "success" | "failed",
  error?: string
}
```

Latest successful document drives the unpublished-changes indicator.

### ApiKeys — retired

Used by the old export system. Untouched during migration; deleted on 2026-09-26 once the old services were decommissioned.

## Enums

**Position:** `Forward`, `Defence`, `Goaltender`.

**GameType:** `CHALLENGE`, `BOTBC`, `LLIHC` selectable; `NIHC` valid on historical games only (3 games in 24/25).

**GoalType:**

| Code | Label | In data today |
|---|---|---|
| `EVEN` | Even Strength | 732 |
| `PP` | Power Play | 52 |
| `SH` | Short Handed | 27 |
| `PS` | Penalty Shot | new (PRD) |
| `EN` | Empty Net | new (PRD) |
| `SO` | Shootout | 5 |

**PenaltyCode** (extracted from the live data — labels are best-guess and need confirmation where marked):

| Code | Label | Count |
|---|---|---|
| `TRIP` | Tripping | 121 |
| `ROUGH` | Roughing | 73 |
| `CHECK` | Checking | 44 |
| `CROSS` | Cross-Checking | 40 |
| `HOOK` | Hooking | 39 |
| `INTRF` | Interference | 38 |
| `TOOM` | Too Many Men | 35 |
| `HOLD` | Holding | 25 |
| `SLASH` | Slashing | 24 |
| `BDYCH` | Body Checking | 22 |
| `HIST` | High Sticking | 19 |
| `DELAY` | Delay of Game | 19 |
| `BOARD` | Boarding | 18 |
| `FIGHT` | Fighting | 16 |
| `UNSP` | Unsportsmanlike Conduct | 11 |
| `MISC` | Misconduct | 7 |
| `MATCH` | Match Penalty | 6 |
| `ELBOW` | Elbowing | 5 |
| `ILLEQUIP` | Illegal Equipment | 4 |
| `CHARG` | Charging | 3 |
| `KNEE` | Kneeing | 3 |
| `CHEB` | Checking from Behind | 2 |
| `AGGR` | Aggressor | 1 |
| `HOST` | Holding the Stick *(confirm)* | 1 |
| `ABUSE` | Abuse of Officials | 1 |
| `EMBEL` | Embellishment | 1 |
| `GOALINTRF` | Goaltender Interference | 1 |
| `THROWSTICK` | Throwing Stick | 1 |
| `RETAL` | Retaliation | 1 |

## Validation rules

- **Player:** number, when present, integer 1–99 (D9); required and unique among `active: true` players, optional for inactive players; `positions` non-empty.
- **Game roster:** only existing players; no duplicates. Removing a player who is referenced by a goal, assist, penalty, netminder, or award is blocked with a clear message until those references are removed.
- **Goals:** scorer/assists must be rostered; assists distinct from scorer and each other; `second` 0–59; minute within game length (60 regulation; SO goals sit outside periods).
- **Penalties:** offender rostered or the literal `BENCH`; duration > 0. Bench PIMs count toward team totals only.
- **Awards/netminder:** must be rostered.
- **Opponent:** name non-empty (trimmed) and unique ignoring case; logo optional, SVG/PNG/JPEG/WebP up to 5 MB. A game's or upcoming game's `opponentId` must reference an existing opponent, and an opponent any game or upcoming game references cannot be deleted.
- **UpcomingGame:** a real calendar date and a valid 24-hour time; a venue for away games and none for home games; NIHC can't be scheduled.
- **Game photos:** at most 6 per game; each key a unique `.webp` under that game's own `games/<_id>/photos/` prefix; alt text and caption trimmed, at most 250 characters. Uploads must decode as JPEG, PNG or WebP, up to 25 MB and 50 megapixels; what's stored is the processed version (upright, sRGB, fitted inside 2400×1350 without cropping or enlarging, WebP q90, all metadata including GPS stripped).
- **Home slides:** at most 12; each key a unique `.webp` under `home/slides/`; caption required, trimmed, at most 120 characters. Uploads are checked and processed like game photos.
- **History:** at most 20 events and 3 alternates per season; the captain can't also be an alternate; an event has either a game or a typed date; photos need alt text and a `.webp` key under their own `history/` prefix. Uploads are checked and processed like game photos.
- **Season:** id `SSN` + 4 digits; name `##/##`; both consistent with each other; `active`, when present, is a boolean.

## Derived stats (the stats engine)

All computed from `Game` documents — never stored as editable data:

- **Player season stats:** games played = rostered games in season; goals = goals with `scoredBy` = player; assists = goals where player is `assist1`/`assist2`; points = goals + assists; PIMs = Σ `duration` of their penalties; `manOfTheMatch` / `warriorOfTheGame` = count of games where awarded.
- **Team season stats:** games played = games in season; goals/assists/PIMs = team totals across games (bench PIMs included); goalsFor/goalsAgainst/wins/draws/losses = per-game `Score` totals (see below) summed and classified across the season — a shootout win counts as a win, not a draw.
- **Score:** team total = non-SO goals (+1 to the shootout winner if SO goals exist); same for opponent. Periods: goals bucketed by 20-minute running-clock periods (minute 0–19:59 → P1, 20–39:59 → P2, 40–59:59 → P3). Verified against sampled historical games; the migration reconciliation ([04](04-migration-plan.md)) validates it against **all** 85 stored scores before the stored field is dropped.

## Indexes

- `Game`: `{ seasonId: 1, date: -1 }`, `{ "team.roster.playerId": 1 }`, `{ "opponentTeam.opponentId": 1 }`, `{ updatedAt: -1 }`
- `Opponent`: unique `{ name: 1 }` with collation `{ locale: "en", strength: 2 }` (case-insensitive); `{ updatedAt: -1 }`
- `UpcomingGame`: `{ date: 1, time: 1 }`, `{ opponentId: 1 }`, `{ updatedAt: -1 }`
- `Player`: unique partial index on `{ number: 1 }` where `active: true`; `{ updatedAt: -1 }`
- `Seasons` / `Team`: `{ updatedAt: -1 }`

(Data volumes are tiny; indexes exist for correctness — the unique number constraint — more than speed.)
