## Why

The photo carousel on the website's home page is written into the website code: 8 photos in `public/images/team/` and a hand-kept list of captions in `app/components/heroSlides.ts`. Adding, removing or reordering a slide means a code change and a deploy. The admin wants to manage it from the portal, the way opponent logos, game photos and player photos already work.

## What Changes

**Portal**
- A new **Home Slides** page (`/home-slides`, linked in the navigation) lists the carousel's slides in order, with previews.
- The admin can add a slide (a photo and a required caption), edit its caption, hide or show it, move it earlier or later, and delete it. There can be at most 12 slides, including hidden ones.
- Uploads go through the existing game-photo processing: upright, all metadata stripped, fitted inside 2400×1350 without cropping or enlarging, stored as WebP.
- A new published file, `home-slides.json`, lists the visible slides in order.
- The app's AWS user gains permission to delete objects under `home/`.

**Website (sibling repo `warriors-website`)**
- The home page carousel reads `home-slides.json` and its photos from the CDN.
- If there are no visible slides, or the file can't be loaded, it shows the bundled 2025/26 squad photo. While loading it shows an empty frame of the same height.
- `heroSlides.ts` and 7 of the 8 bundled photos are deleted. `LLIHC-Team-26.jpg` stays, because it is the fallback and also the site's social-share image.

**Existing slides**
- The admin re-adds the 8 existing slides through the new page. There is no import script.

Out of scope:
- Links, buttons or separate alt text on slides. The caption stays the alt text, as today.
- Replacing a slide's photo in place. Add the new slide and delete the old one.
- Cropping, focal points, scheduling, and changing autoplay speed.
- The fixed line above the caption ("Peterborough Warriors · Est. 2013 · …"), the club partner logos and the social-share image. These stay in the website code.

## Capabilities

### New Capabilities
- `home-carousel`: managing the home page slides in the portal, storing their photos, publishing `home-slides.json`, and how the website shows them, including its fallback.

### Modified Capabilities

None. The navigation link, schema and repository are specified inside `home-carousel`. The open changes `add-upcoming-games` and `active-season` already modify the shared `portal-shell`, `data-access-layer` and `entity-schemas` specs, and a second edit to the same requirements would be overwritten when they are archived.

## Impact

- **Portal code:** new schema, repository, service, artifact generator and `app/home-slides/` page; additions to `lib/publish/` (`generate.ts`, `run.ts`, `cli.ts`, `status.ts`, `schemas.ts`), the collection names and the navigation in `app/layout.tsx`.
- **Data:** a new `HomeCarousel` collection holding one document. No existing data changes, so there is no migration. Backups already cover every collection.
- **Infra:** one IAM statement in `infra/terraform/iam.tf`, applied by the admin. No CDN change.
- **Website code:** `app/data/client.ts`, `app/data/types.ts`, `app/components/HeroBanner.tsx` and its CSS, `app/routes/home.tsx`, `hero-slides.test.ts`; removal of `heroSlides.ts` and 7 photos.
- **Dependencies:** none new in either repo.
- **Docs:** `docs/02-architecture.md`, `docs/03-data-model.md`, `fixtures/golden/README.md`, and the Obsidian vault.
