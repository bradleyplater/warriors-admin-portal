## Context

The website's player page (`app/routes/player.tsx`) shows a photo in a 220px-wide, 4:5 slot with `object-fit: cover; object-position: top center`. It finds photos with `import.meta.glob("/public/images/players/*.jpg")` and shows a silhouette for players without one. There are 34 bundled JPEGs (15 MB). Their sizes range from 200×200 to 5568×3712, and most are landscape. The website crops them to the slot.

In the portal, `Player.imagePath` is an optional free-text string, typed into an "Image identifier" box. Nothing uploads to it, nothing publishes it, and the website ignores it. Production contents of `imagePath` are unknown: the MongoDB MCP connection failed during proposal.

Precedent this change follows:
- **Opponent logos** (add-opponents): the file input lives in the entity's own create/edit form; a service validates everything before writing, inserts the document before uploading on create, and uses a fresh key per upload with compensating deletes; a read-through preview route; IAM `DeleteObject` scoped to a prefix.
- **Game photos** (add-game-photos): sharp processing (`lib/game-photos.ts`): decode to check the format, `rotate()`, fit inside a box, sRGB, WebP q90, no metadata. `sharp` is a direct dependency and `bodySizeLimit` is already `26mb`.
- The website turns S3 keys into CDN URLs with `assetUrl()`.

The admin approved these decisions before the proposal: process like game photos; replace `imagePath` with `photo: { key }`; import the 34 bundled photos with a one-off script; ship the website change in the same change.

## Goals / Non-Goals

**Goals:**
- Upload, replace and remove a player's photo from the player create/edit forms.
- Store each photo processed for the website: small, consistent, no GPS metadata.
- Publish the key in `players.json` and have the website read photos from the CDN.
- Move the 34 existing photos into S3 without re-uploading them by hand.

**Non-Goals:**
- Cropping or focal-point editing. The website's `cover`/top-centre crop stays.
- Player photos in the roster list or elsewhere.
- Responsive variants or `srcset`.
- HEIC input.
- Deleting players (no UI exists).

## Decisions

### D1. `Player.photo?: { key }` replaces `imagePath`
The key is `players/<playerId>/photo-<epochMillis>.webp`. The schema checks that it sits under the player's own prefix and ends in `.webp`, like game photo keys. `contentType` is not stored, because every stored photo is WebP.

It's an object rather than a bare string so it matches `Opponent.logo` and `Game.photos[]`, and so alt text or a focal point can be added later without another rename.

Reusing `imagePath` was rejected: its existing meaning ("bare filename, typed by hand") would linger in docs, specs and any old data, and the name doesn't say it's an uploaded, processed object.

`imagePath` is removed from the schema, form, form parsing, seed types and docs. Zod strips unknown keys on read, so an old document with `imagePath` still parses. But `updatePlayer` uses `$set` with only the parsed fields, so a stale `imagePath` would sit in the document forever. That's why prod is checked and cleaned first (Migration Plan step 1).

### D2. Processing: share the game-photo pipeline, with a 1200×1200 box
`lib/game-photos.ts`'s `processPhoto` is generalised into a shared `lib/photo-processing.ts` taking the box as a parameter. Game photos pass 2400×1350; player photos pass 1200×1200. The format check, pixel limit, 25 MB cap, `rotate()`, sRGB, WebP q90/effort 6 and metadata stripping are identical, and so are the error messages. `lib/game-photos.ts` keeps its exported names (re-exporting or wrapping), so game-photo code and tests don't change.

**Size.** The website slot is at most 220×275 CSS px, so a 2× screen needs about 440×550 after cropping. Because the source is cropped with `cover`, a landscape photo is shown at the slot's height, so its useful width is much more than 550. Fitting inside 1200×1200 leaves every orientation at least ~800px on its short side for typical 3:2 photos, which comfortably covers 2× after the crop, and keeps files around 100–250 KB. Fitting inside a box (not cropping to 4:5) keeps the full photo, so a future layout change or focal-point feature isn't stuck with a bad crop.

Rejected: cropping to 4:5 in the portal. It would bake today's layout into the stored file and needs a crop UI to be safe.

### D3. Upload inside the player form, via a service like opponents
`lib/players/service.ts` gets `createPlayerWithPhoto(input, file?)` and `updatePlayerWithPhoto(id, input, file?, removePhoto)`, following `lib/opponents/service.ts`:

1. Parse the form fields with `PlayerCreateInputSchema` and process the photo (D2). If either fails, return field errors; nothing has been written.
2. **Create:** insert the player (shirt-number collisions return a field error here, before any upload), put the object, `$set` `photo`. If the put or set fails, delete the object quietly and delete the new player, then rethrow.
3. **Update with a new file:** put the new object, update the player with the fields and the new `photo`. If the update fails, delete the new object quietly (and return the shirt-number error if that was the cause). After success, delete the old object quietly.
4. **Update with "Remove photo":** update the fields and `$unset` `photo`, then delete the old object quietly. A new file takes precedence over the remove tick.
5. **Update with neither:** as today.

The photo is processed before the document is touched, so an invalid file never creates or changes a player. Writing the object before pointing the document at it means the document never points at a missing file; at worst an object is orphaned, which is accepted as for logos.

The server actions in `app/players/actions.ts` call the service instead of the repository directly. `PlayerFormState` gains a `photo` error key. The form uses `encType` via the action form (multipart is automatic for server actions with a file input).

Rejected: a separate photo section with its own actions, as game photos have. A player has one photo, it belongs with the other player fields, and the logo flow already shows the one-form approach working.

### D4. Repository: `updatePlayer` sets or unsets `photo`
`updatePlayer` gains an option to `$unset` `photo`, alongside the existing `excludeFromStatAwards` unset handling. `photo` set via `$set` works today once it's in `PlayerCreateInput`. Every change goes through `stampUpdate()`, so `updatedAt` moves and the existing unpublished-changes check (`getPlayersLatestUpdatedAt`) picks it up with no extra work.

### D5. S3 helpers and preview route mirror opponent logos
`lib/player-photos.ts` has `buildPlayerPhotoKey`, `uploadPlayerPhoto`, `deletePlayerPhotoQuietly` and `readPlayerPhoto`, modelled on `lib/opponent-logos.ts`. `app/players/[id]/photo/route.ts` mirrors `app/opponents/[id]/logo/route.ts`: looks up the player, 404s when there's no photo or `NoSuchKey` (seed data), and serves `image/webp` with `nosniff` and `private, max-age=31536000, immutable`. A `PlayerPhoto` component links to it with `?v=<key>` and shows a "No photo" placeholder otherwise, like `OpponentLogo`.

### D6. Publish: `photo` as a bare key in `players.json`
`generatePlayersArtifact` adds `photo: player.photo.key` when present and omits it otherwise. Players without photos produce byte-identical output, so their checksums don't change. The field is a plain string, like `logoImage`, because the website only needs the key and already has the name for alt text. The publish schema gains `photo: z.string().optional()`.

### D7. IAM: `s3:DeleteObject` on `players/*`
A new `DeletePlayerPhotos` statement next to `DeleteOpponentLogos` and `DeleteGamePhotos`, scoped to the prefix. No CDN change: the distribution already serves everything except `backups/`.

### D8. One-off import script
`lib/players/import-photos-cli.ts <path-to-website>/public/images/players [--apply]`, run with `tsx` like `awards:import`, with `players:import-photos` and `players:import-photos:prod` npm scripts (the prod one through `scripts/with-env.mjs .env.production.local`). Being TypeScript under `lib/`, it calls the same processing (D2) and S3 helpers (D5) as the form.

For each `PLR*.jpg` it looks up the player by `_id`:
- no match → report "no such player", skip
- player already has `photo` → report "already has a photo", skip (makes re-runs safe)
- otherwise → process; in dry-run print the processed size and planned key; with `--apply` put the object and `$set` `photo` + `updatedAt` on that player only.

It prints a summary (imported / skipped / failed). One failure doesn't stop the rest. A DB backup is taken before the apply run (existing backup script). The script is deleted in a follow-up commit after the prod run, and the run is recorded in `docs/03-data-model.md` and the vault, as with the opponents migration.

### D9. Website
`Player` gains `photo?: string`. `routes/player.tsx` drops `import.meta.glob` and `PLAYER_IMAGE_IDS`, and renders `<img src={assetUrl(player.photo)} …>` when `player.photo` is set, otherwise the silhouette. `public/images/players/` is deleted. The CSS crop is unchanged.

## Risks / Trade-offs

- **[Website merged before prod has photo keys]** Every player would show the silhouette. → The website PR merges only after the import has run and a publish has put the keys on the CDN (Migration Plan). Before then, the website keeps using bundled files.
- **[Stale `imagePath` data in prod]** Unknown until checked. → Step 1 checks; any values are shown to the admin and only removed after a backup and sign-off.
- **[Crop changes slightly]** Bundled photos are re-encoded and some are scaled. Fit-inside keeps the aspect ratio, so `cover`/top-centre crops the same region. → Compare a handful of players before and after during rollout.
- **[Bundled file names that don't match a player]** → Dry run lists them; the admin decides by hand (upload through the form, or ignore).
- **[Orphaned objects]** A crash between put and document update leaves a stray object. → Accepted, as for logos and game photos.
- **[`processPhoto` refactor breaks game photos]** → Game-photo unit, integration and e2e tests run unchanged against the shared module.
- **[S3 emulator in tests]** Service and e2e tests need Moto on :4566 (`.env.local` still says :9000). Fixture images are generated with sharp in tests.

## Migration Plan

1. **Check prod for `imagePath`** (read-only count + list). If any exist, show them to the admin; with sign-off, back up and `$unset imagePath` on just those players.
2. Merge the portal PR with CI green.
3. Apply the Terraform IAM change to prod (the admin runs the apply).
4. Run the import script as a dry run against prod with the website's `public/images/players/`; the admin reviews the output.
5. Back up, then run with `--apply`. Check a few players' previews in the portal.
6. Publish. Check `players.json` on the CDN has `photo` keys and a few WebP URLs load.
7. Merge the website PR (which deletes the bundled files); check player pages on desktop and phone.
8. Delete the import script and record the run in docs.

**Rollback:** before step 7, revert the portal commit; the website still uses bundled files. Old code's schema strips `photo` on read, and `updatePlayer` uses `$set`, so `photo` stays in the documents untouched. After step 7, reverting the website PR restores the bundled files from git.

## Open Questions

- Should the roster list or awards pages show player photos later? Deferred; nothing here blocks it.
