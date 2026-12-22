## Why

The website's player page shows a photo for 34 players, but those photos are JPEGs bundled into the website repo (`public/images/players/<playerId>.jpg`, 15 MB). Adding or changing one means a website code change and deploy. The portal has a `Player.imagePath` text box, but it is free text that nothing uploads to and nothing publishes. The admin wants to upload player photos in the portal, the same way opponent logos work, and have them appear on the website after the next publish.

## What Changes

- **BREAKING (data):** `Player.imagePath` is replaced by an optional `Player.photo = { key }`. The key is `players/<playerId>/photo-<epochMillis>.webp` and is set only by an upload. The "Image identifier" text box is removed from the player form. If any production player has an `imagePath`, it is reviewed and removed in a backed-up step before deploy (prod has not been checked yet).
- The player create and edit forms get a photo file input, like the opponent form's logo input. The edit form also shows the current photo and has a "Remove photo" option.
- On upload, the portal processes the photo with the same sharp pipeline as game photos: EXIF rotation applied, all metadata (including GPS) stripped, sRGB, scaled down to fit 1200×1200 without cropping or enlarging, encoded as WebP q90.
- Each upload gets a fresh S3 key, so the CDN never serves a stale photo. The old object is deleted only after the document points at the new one.
- A read-through route (`/players/[id]/photo`) serves previews inside the portal, like the opponent logo route.
- `players.json` gains an optional `photo` field holding the S3 key, omitted when a player has none.
- Terraform IAM gains `s3:DeleteObject` on `players/*`.
- A one-off import script (dry-run by default) uploads the website's 34 bundled photos through the same pipeline and sets each player's `photo`. It is deleted once it has run against prod.
- **Website (sibling repo `warriors-website`):** the `Player` type gains `photo?`; `routes/player.tsx` uses `assetUrl(photo)` instead of the bundled-file lookup, and `public/images/players/` is deleted.

Out of scope:
- Cropping or repositioning photos in the portal. The website already crops to its 4:5 slot with `object-fit: cover`, top-centred.
- Showing player photos anywhere else in the portal or website (roster list, awards).
- HEIC input, as with game photos.
- Deleting players. There is no UI for it today; if it is added it must delete the photo too.

## Capabilities

### New Capabilities
- `player-photos`: uploading, replacing and removing a player's photo, file validation and processing, S3 storage and the preview route, publishing the key in `players.json`, and the one-off import of the website's bundled photos.

### Modified Capabilities
- `entity-schemas`: the Player schema drops `imagePath` and accepts an optional `photo: { key }` whose key must sit under that player's own `players/<id>/` prefix and end in `.webp`.
- `player-management`: the create and edit forms replace the "image identifier" text field with a photo upload (and, on edit, a remove option).
- `seed-data`: seed players cover "with a photo" instead of "with an image URL".

## Impact

- **Portal code:**
  - `lib/schemas/player.ts` (the `photo` shape, `imagePath` removed)
  - `lib/repositories/players.ts` (set and unset `photo`)
  - shared sharp processing pulled out of `lib/game-photos.ts` so both photo types use it with their own box size
  - new `lib/player-photos.ts` (S3 put/delete/read) and `lib/players/service.ts` (create/update with photo, compensating deletes), modelled on `lib/opponent-logos.ts` and `lib/opponents/service.ts`
  - `app/players/` form, form parsing, actions, a `PlayerPhoto` preview component and `app/players/[id]/photo/route.ts`
  - `lib/publish/artifacts/players.ts` and `lib/publish/schemas.ts`
  - `seed/` data and types
  - a temporary `lib/players/import-photos-cli.ts` with npm scripts
- **Dependencies:** none new; `sharp` is already direct. `bodySizeLimit` is already `26mb`.
- **Data:** check prod for `imagePath`; if present, back up and `$unset` it with sign-off. Then the import script sets `photo` on up to 34 players.
- **Infra:** one IAM statement in `infra/terraform/iam.tf`, applied to prod. No CDN change.
- **Website:** `app/data/types.ts`, `app/routes/player.tsx`, delete `public/images/players/`.
- **Docs:** `docs/03-data-model.md`, `docs/01-product-requirements.md`, `fixtures/golden/README.md`, the Obsidian vault data-model note.
