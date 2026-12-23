## Context

The website's `HeroBanner` shows 8 slides from a hard-coded list, each `{ image, caption }`. The caption is also the image's alt text. It moves on every 5 seconds (paused on hover or focus, and off for reduced motion) and has dots, a counter, arrows, arrow keys and swipe. The frame is `clamp(200px, 66vw, 560px)` tall, and photos use `object-fit: scale-down`, so they are never cropped or enlarged. That was a deliberate fix, guarded by a test, for heads being cut off.

The banner is also rendered in the home route's `HydrateFallback`, so today the first photo is in the pre-rendered HTML.

`LLIHC-Team-26.jpg` is used in a second place: `app/helpers/seo.ts` uses it as the social-share image.

In the portal, game photos (add-game-photos) are the closest match: an ordered, capped list of processed photos embedded in one document, with add, edit text, move and delete.

The admin approved these choices before this proposal: both repos in scope; photo plus required caption only; Earlier/Later ordering and a "Show on website" tick; 12 slides at most; game-photo sizing; existing slides re-added by hand; squad-photo fallback with an empty frame while loading.

## Goals / Non-Goals

**Goals:**
- The admin can change the carousel without a code change.
- The website never shows a broken or empty carousel.
- Reuse the existing photo, publish and form patterns.

**Non-Goals:**
- Links, separate alt text, in-place photo replacement, cropping, scheduling.
- Managing other home page content.
- An import script for the 8 existing slides.

## Decisions

### D1. One document holds the whole list
A new collection, `HomeCarousel`, holds a single document:

```ts
{
  _id: "HOME",
  slides: [{ key: string, caption: string, visible: boolean }],  // array order = display order, at most 12
  createdAt: Date, updatedAt: Date
}
```

The main reason is the unpublished-changes indicator. It compares each collection's newest `updatedAt` with the last publish, so deleting a separate document leaves no trace (a known gap recorded in add-upcoming-games). With one document, deleting a slide bumps `updatedAt` like any other edit. It also makes ordering just the array order, and lets one atomic update enforce the limit.

Rejected: one document per slide with an `order` number, which has the delete gap and needs renumbering.

The document is created by the first add. Until then the repository returns an empty list, so no seed data or migration is needed.

`caption` is trimmed, required and at most 120 characters. Today's longest is about 40, and the caption sits in a narrow bar on phones.

### D2. Slides are identified by their S3 key
As with game photos, every edit names the slide by `key`, never by position, so a stale tab can't change the wrong slide. The key is `home/slides/<epochMillis>-<hex>.webp`. The schema checks the prefix, the `.webp` ending and that keys are unique. Every upload gets a fresh key, so the CDN never needs invalidating for photos.

### D3. Processing reuses `processPhoto`
The game-photo box (2400×1350) fits here too: the banner is at most 560 CSS px tall, so 1350px covers 2× screens. The 8 existing photos are all smaller than the box (at most 1919×1279), so they keep their size. `lib/home-slides/service.ts` calls `processPhoto` and the shared S3 helpers in `lib/photos.ts`, as award photos do.

### D4. Repository and service
`lib/repositories/home-carousel.ts` follows the photo functions in `games.ts`:
- **Add:** make sure the document exists (an upsert with `$setOnInsert`, tolerating a duplicate-key race), then `$push` with the limit in the update's filter, so two concurrent adds can't create a 13th slide.
- **Edit, move, delete:** read, change, validate, then update only if `slides` is still what was read, with one retry.

`lib/home-slides/service.ts`:
- **Add:** check the caption and file size, check the limit early, process, put the object, then add the slide. If the last step fails, delete the new object. Nothing is stored for an invalid caption or file.
- **Delete:** remove the slide first, then delete the object, best effort. A failed S3 delete only leaves a harmless orphan.

### D5. Portal page
`/home-slides` shows "N of 12", an add form, and a card per slide in display order.
- **Add form:** photo, caption and "Show on website" (ticked by default). One slide at a time, because each needs a caption. New slides go last.
- **Slide card:** preview, position, a "Hidden" badge when hidden, a small form for caption and "Show on website", Earlier/Later, and Delete with a confirmation.
- **Previews:** `/home-slides/photos/[name]` reads the object through the portal, serving only keys on the current list.
- The page says that the squad photo is shown when no slide is visible, and that changes appear after the next publish.

It uses the existing `app/_ui` components. The add-slide action takes one 25 MB photo, within the existing `26mb` body limit.

### D6. `home-slides.json`
A bare array of the visible slides in order:

```json
[{ "key": "home/slides/1797900000000-a1b2c3.webp", "caption": "The 2025/26 squad" }]
```

It is `[]` when nothing is visible or the document doesn't exist. Hidden slides are left out completely, so the website needs no filtering and a hidden caption isn't public. The existing pipeline handles upload, checksum and CDN invalidation for the new path.

### D7. Website: load the list in the route loader
`getHomeSlides()` in `app/data/client.ts` fetches the file, memoised like the others. It resolves to `[]` on a fetch error or if the content isn't a list of `{ key, caption }`, so it can never fail the home page. `home.tsx` calls it in `clientLoader` alongside the other files and passes the result to `HeroBanner`.

`HydrateFallback` renders the empty frame, with the same photo height and caption bar as the loaded banner, so the page doesn't jump.

Rejected:
- **Squad photo while loading:** it would flash and then be swapped for the first slide on every visit.
- **Fetching inside `HeroBanner`:** photos could start sooner than the largest JSON file, but the banner is mounted twice (fallback, then page) and would need extra state to avoid flickering between them.
- **Fetching the list at build time:** the pre-rendered slides would go stale until the next deploy, which is the problem being solved.

### D8. Website: broken photos and the fallback
Deleting a slide in the portal deletes its photo at once, but the live `home-slides.json` still lists it until the next publish. So a slide whose image fails to load is dropped from the carousel. If no slide is left, the squad photo is shown with the caption "The 2025/26 squad".

With only one slide (or the fallback), the dots, counter, arrows and autoplay are left out.

### D9. IAM
A `DeleteHomeSlides` statement allows `s3:DeleteObject` on `home/*`, scoped like the other photo prefixes. Uploads and CDN reads already work for any prefix outside `backups/`.

## Risks / Trade-offs

- **[Website merged before slides are published]** Visitors would see only the squad photo. → The website PR merges last, after the CDN check.
- **[Hero photo appears later than today]** It now waits for the JSON files instead of being in the first HTML, and that HTML no longer contains a hero photo. → Accepted by the admin. The heading, title and share image stay in the HTML, and the empty frame prevents a layout jump.
- **[Deleting before publishing]** The live site may briefly drop a slide early. → D8 hides it cleanly; the CDN usually still has the photo cached.
- **[Deleted photos can't be recovered]** Database backups don't include photos. → Delete asks for confirmation, and hiding is the reversible option.
- **[IAM not applied]** Deleting still removes the slide but leaves its object behind. → Apply IAM before using the page in production.
- **[E2E shares one document]** Unlike games or players, there's only one carousel per database. → The carousel spec cleans up the slides it adds and doesn't assume the list starts empty.

## Migration Plan

1. Merge the portal PR with CI green.
2. The admin reviews and applies the Terraform IAM change.
3. Back up the production database.
4. The admin adds the 8 existing slides at `/home-slides`, in this order, from the website's `public/images/team/`:

   | # | File | Caption |
   |---|---|---|
   | 1 | `charity-game.jpg` | The Warriors at a club charity game |
   | 2 | `LLIHC-Team-26.jpg` | The 2025/26 squad |
   | 3 | `tournament-win.jpg` | Celebrating a tournament win |
   | 4 | `tournament.jpg` | On the ice at a club tournament |
   | 5 | `tournament-2.jpg` | Lining up at a club tournament |
   | 6 | `tournament-3.jpg` | Tournament weekend with the Warriors |
   | 7 | `netherlands.jpg` | The Warriors on tour in the Netherlands |
   | 8 | `romford.jpg` | Road trip to Romford |

5. Publish. Check that `home-slides.json` on the CDN lists all 8 and that every photo loads.
6. Merge the website PR, then check the home page on desktop and phone.

**Rollback:** before step 6 the live website doesn't use any of this, so reverting the portal PR is enough. After step 6, reverting the website PR brings back the built-in slides. The new collection and photos can stay; nothing else reads them.

## Open Questions

None.
