## 1. Prod data check (before any code merges)

- [x] 1.1 Read-only check of prod `Player` for documents with `imagePath`: count and list `_id`, name, value. Show the result to the user.
- [x] 1.2 If any exist: with the user's sign-off, run `backup:run:prod`, then `$unset imagePath` on exactly those players and re-check the count is 0. If none exist, record that and skip. Checked 2026-12-18: 95 players, 0 with `imagePath`, so skipped.

## 2. Portal: schema

- [x] 2.1 In `lib/schemas/player.ts`, remove `imagePath` and add optional `photo: { key }`. Add a refinement that the key matches `players/<_id>/<name>.webp`; on `PlayerCreateInputSchema` (no `_id`), check only the `players/` prefix and `.webp` suffix. Export a `PlayerPhoto` type.
- [x] 2.2 Unit tests covering each modified `entity-schemas` scenario: valid key, another player's key, `.jpg` key, legacy `imagePath` stripped. Remove the `imagePath` tests.

## 3. Portal: processing and storage

- [x] 3.1 Move the body of `processPhoto` from `lib/game-photos.ts` into `lib/photo-processing.ts`, taking the fit box as a parameter. Keep `lib/game-photos.ts`'s exports and behaviour (2400×1350) unchanged by delegating.
- [x] 3.2 Create `lib/player-photos.ts` with `PLAYER_PHOTO_BOX` (1200×1200), `processPlayerPhoto`, `buildPlayerPhotoKey(playerId)` (`players/<id>/photo-<epochMillis>.webp`), `uploadPlayerPhoto`, `deletePlayerPhotoQuietly` and `readPlayerPhoto`, modelled on `lib/opponent-logos.ts`.
- [x] 3.3 Unit tests: 5568×3712 → 1200×800; 570×426 not enlarged; portrait fits by height; GPS EXIF removed; GIF and garbage bytes rejected; >25 MB rejected before decoding; key format. Confirm the existing game-photo unit tests still pass unchanged.

## 4. Portal: data access and service

- [x] 4.1 Let `updatePlayer` in `lib/repositories/players.ts` `$unset` `photo` (alongside the existing `excludeFromStatAwards` handling), still stamping `updatedAt`.
- [x] 4.2 Create `lib/players/service.ts` with `createPlayerWithPhoto` and `updatePlayerWithPhoto(id, input, file, removePhoto)` per design D3: validate fields and process the photo before any write; create inserts first then uploads, deleting the player and object on failure; update uploads to a fresh key, updates, then quietly deletes the old object; remove unsets then deletes; a new file beats the remove tick; `DuplicateShirtNumberError` becomes a field error with no object left behind.
- [x] 4.3 Integration tests against Mongo + Moto for every `player-photos` upload/replace/remove scenario, including: invalid shirt number with a valid photo writes nothing to S3; S3 failure on create leaves no player; update failure keeps the old key and object; `updatedAt` advances on add, replace and remove.

## 5. Portal: forms, actions and preview

- [x] 5.1 Update `app/players/form-parsing.ts`: drop `imagePath`; read the `photo` file (zero-byte = none, like `logoFromFormData`) and the `removePhoto` checkbox. Update its unit tests.
- [x] 5.2 Switch `createPlayerAction` and `updatePlayerAction` to the service; add a `photo` key to `PlayerFormState` errors.
- [x] 5.3 Add `app/players/[id]/photo/route.ts` (design D5) and a `PlayerPhoto` component with a "No photo" placeholder.
- [x] 5.4 In `PlayerForm.tsx`, replace the "Image identifier" field with a photo file input (JPEG/PNG/WebP), show the current photo on edit, and add a "Remove photo" checkbox when the player has one. Use `app/_ui` components.
- [x] 5.5 E2E (`e2e/player-photos.spec.ts`): create a player with a photo and see it on the edit page; replace it; remove it; an unsupported file shows the field error; the publish bar shows unpublished changes.

## 6. Portal: publish

- [x] 6.1 Add optional `photo: z.string()` to the players artifact schema in `lib/publish/schemas.ts`.
- [x] 6.2 Emit `photo` from `generatePlayersArtifact` when the player has one; omit it otherwise.
- [x] 6.3 Unit tests: with and without a photo; golden-fixture comparison unchanged; output validates against the schema.

## 7. Seed data

- [x] 7.1 Replace `imagePath` in `seed/types.ts` and `seed/data/players.ts` with a `photo` key under the player's prefix (no object needed; the preview route 404s, as with seeded opponent logos). Update any seed verification test that checks the "image URL" coverage.

## 8. Import script

- [x] 8.1 Add `lib/players/import-photos-cli.ts` per design D8, with `players:import-photos` and `players:import-photos:prod` npm scripts. Dry run by default; `--apply` writes; skips unknown and already-photographed players; per-file report and summary; one failure doesn't stop the rest.
- [x] 8.2 Integration test against Mongo + Moto: dry run writes nothing; apply imports a matching file; unknown file and already-photographed player are skipped; re-running is a no-op.

## 9. Infra

- [x] 9.1 Add a `DeletePlayerPhotos` statement (`s3:DeleteObject` on `${bucket}/players/*`) to `infra/terraform/iam.tf`, commented like the others.
- [x] 9.2 Run `terraform plan` for the user to review; the user runs the apply against prod.
- [x] 9.3 Once applied, delete the 6 stray test objects an e2e run accidentally uploaded to prod on 2026-12-18 (via a reused, prod-connected dev server; its 14 players and 7 opponents were already deleted after backup `backups/2026-12-18T17-39-43-907Z`): `players/PLR129539/photo-1797613501415.webp`, `players/PLR129539/photo-1797613505495.webp`, `players/PLR244855/photo-1797613414599.webp`, `players/PLR244855/photo-1797613422153.webp`, `players/PLR654777/photo-1797613451135.webp`, `players/PLR654777/photo-1797613454511.webp`.

## 10. Docs

- [x] 10.1 Update `docs/03-data-model.md` (Player `photo`, key format, `imagePath` removed and why) and `docs/01-product-requirements.md` (the image field row).
- [x] 10.2 Update `docs/02-architecture.md` (the `players/` S3 prefix and shared photo processing) and `fixtures/golden/README.md` (`players.json` `photo`).
- [x] 10.3 Update the Obsidian vault's Player data-model and publish notes.

## 11. Website (`warriors-website`)

- [x] 11.1 Add `photo?: string` to the `Player` type in `app/data/types.ts`.
- [x] 11.2 In `app/routes/player.tsx`, remove the `import.meta.glob` lookup and `PLAYER_IMAGE_IDS`; render `assetUrl(player.photo)` when present, otherwise the silhouette.
- [x] 11.3 Delete `public/images/players/`.
- [x] 11.4 Tests: a player with `photo` renders an `<img>` with the CDN URL; a player without shows the silhouette.
- [x] 11.5 Open the website PR linking the portal PR, marked not to merge until rollout step 12.4.

## 12. Rollout (manual, with the user)

- [x] 12.1 Merge the portal PR and apply IAM (9.2).
- [x] 12.2 Run `players:import-photos:prod` as a dry run against the website's `public/images/players/`; the user reviews the output.
- [x] 12.3 Back up, run with `--apply`, and spot-check a few player previews in the portal.
- [x] 12.4 Publish; check `players.json` on the CDN has `photo` keys and the WebP URLs load. Then merge the website PR and check player pages on desktop and a phone, comparing crops with the old photos.
- [x] 12.5 Delete the import CLI and its npm scripts, and record the run in `docs/03-data-model.md` and the vault. The import requirement was dropped from the spec at the same time, since the script no longer exists.
