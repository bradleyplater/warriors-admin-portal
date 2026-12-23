# home-carousel Specification

## Purpose
Defines how the photo carousel on the website home page is managed in the portal, stored, published as `home-slides.json`, and shown by the website, including its fallback.
## Requirements
### Requirement: Home carousel document
The system SHALL store the home page carousel as a single `HomeCarousel` document holding an ordered `slides` list, where each slide has a `key`, a `caption` and a `visible` flag. There SHALL be at most 12 slides, including hidden ones. Each `key` SHALL be a unique `.webp` S3 key under `home/slides/`. Each `caption` SHALL be trimmed, non-empty and at most 120 characters. When the document does not exist, the carousel SHALL be treated as empty.

#### Scenario: Valid carousel passes
- **WHEN** a carousel with 2 slides, each with a unique `home/slides/<name>.webp` key, a caption and a `visible` flag, is validated
- **THEN** validation succeeds

#### Scenario: Key outside the prefix is rejected
- **WHEN** a slide's key is `players/PLR000001/photo-1.webp` or ends in `.jpg`
- **THEN** validation fails with an error on that slide's `key`

#### Scenario: Too many slides are rejected
- **WHEN** a carousel with 13 slides is validated
- **THEN** validation fails with "The carousel can have at most 12 slides"

#### Scenario: No document yet
- **WHEN** the carousel is read from a database with no `HomeCarousel` document
- **THEN** an empty list of slides is returned

### Requirement: Home Slides page
The portal SHALL provide a page at `/home-slides`, linked from the shell navigation as "Home Slides", that shows every slide in display order with its photo, caption, position and whether it is hidden, along with how many of the 12 slots are used.

#### Scenario: Slides listed in order
- **WHEN** the admin opens `/home-slides` and the carousel has 3 slides, the second of them hidden
- **THEN** all 3 are shown in display order with previews, the second is marked "Hidden", and the page shows "3 of 12"

#### Scenario: No slides
- **WHEN** the admin opens `/home-slides` and there are no slides
- **THEN** the page says there are no slides and that the website shows the squad photo until some are added

#### Scenario: Navigation link
- **WHEN** the admin views any portal page
- **THEN** the shell navigation contains a "Home Slides" link to `/home-slides`

### Requirement: Add a slide
The admin SHALL be able to add a slide by choosing a photo, entering a caption and choosing whether to show it on the website, which SHALL be ticked by default. The new slide SHALL go last. The caption and the photo SHALL both be checked before anything is stored.

#### Scenario: Add a visible slide
- **WHEN** the admin adds a valid JPEG with the caption "Road trip to Romford" to a carousel of 7 slides
- **THEN** the carousel has 8 slides, the new one is last and visible, and its processed WebP is stored under `home/slides/`

#### Scenario: Add a hidden slide
- **WHEN** the admin unticks "Show on website" and adds a slide
- **THEN** the slide is stored as hidden

#### Scenario: Missing caption
- **WHEN** the admin submits a valid photo with a blank caption
- **THEN** the form shows "Caption is required" and nothing is stored in S3 or the database

#### Scenario: Missing photo
- **WHEN** the admin submits a caption without a photo
- **THEN** the form shows "Choose a photo to upload" and nothing is stored

#### Scenario: Carousel is full
- **WHEN** the carousel has 12 slides
- **THEN** the page shows no add form and says the limit has been reached, and an add request that arrives anyway fails with "The carousel can have at most 12 slides" and leaves no object in S3

#### Scenario: Storing the slide fails
- **WHEN** the photo has been uploaded but the database update fails
- **THEN** the uploaded object is deleted and the carousel is unchanged

### Requirement: Slide photo processing
Slide photos SHALL be checked and processed the same way as game photos. Only JPEG, PNG and WebP files that decode successfully, up to 25 MB and 50 megapixels, SHALL be accepted. The stored photo SHALL be an upright sRGB WebP with all metadata removed, scaled down to fit inside 2400×1350, and never cropped or enlarged. Each upload SHALL get a new key.

#### Scenario: Large photo is scaled down whole
- **WHEN** a 6000×4000 JPEG with GPS data is added
- **THEN** the stored WebP is 2025×1350 and contains no EXIF metadata

#### Scenario: Smaller photo keeps its size
- **WHEN** a 1440×1080 JPEG is added
- **THEN** the stored WebP is 1440×1080

#### Scenario: Unsupported file
- **WHEN** the admin chooses a HEIC, GIF or damaged file
- **THEN** the form shows an error on the photo field and nothing is stored

### Requirement: Edit, reorder and delete slides
The admin SHALL be able to change a slide's caption and visibility, move it one place earlier or later, and delete it. Deleting SHALL ask for confirmation, remove the slide, and then delete its S3 object. A failure to delete the object SHALL NOT fail the delete.

#### Scenario: Edit a caption
- **WHEN** the admin saves a new caption for a slide
- **THEN** the caption is stored trimmed, and the slide keeps its photo, position and visibility

#### Scenario: Blank caption on edit
- **WHEN** the admin clears a slide's caption and saves
- **THEN** the form shows "Caption is required" and the slide is unchanged

#### Scenario: Hide a slide
- **WHEN** the admin unticks "Show on website" and saves
- **THEN** the slide is marked hidden and keeps its position and photo

#### Scenario: Move a slide
- **WHEN** the admin moves the third slide earlier
- **THEN** it becomes the second slide and the others keep their relative order

#### Scenario: Move controls at the ends
- **WHEN** the admin views the first and last slides
- **THEN** the first has no "Earlier" control and the last has no "Later" control

#### Scenario: Delete a slide
- **WHEN** the admin deletes a slide and confirms
- **THEN** the slide is removed and its S3 object is deleted

#### Scenario: Stale page
- **WHEN** the admin edits a slide that has been deleted in another tab
- **THEN** no other slide is changed

### Requirement: Preview slide photos in the portal
The portal SHALL serve slide previews through its own route, reading the stored object, and only for keys on the current carousel.

#### Scenario: Preview served
- **WHEN** a preview of a current slide is requested
- **THEN** it is served as `image/webp` with `X-Content-Type-Options: nosniff`

#### Scenario: Unknown or missing photo
- **WHEN** a preview is requested for a key that isn't on the carousel, or whose object doesn't exist
- **THEN** the route returns 404

### Requirement: Publish the home carousel
Publishing SHALL generate `home-slides.json`: an array of `{ key, caption }` for the visible slides in display order. It SHALL be an empty array when no slide is visible. Hidden slides SHALL NOT appear in it. Every change to the carousel, including a delete, SHALL make the portal show unpublished changes.

#### Scenario: Visible slides published in order
- **WHEN** the carousel has slides A, B (hidden) and C, and the admin publishes
- **THEN** `home-slides.json` contains A then C, each with only `key` and `caption`

#### Scenario: Nothing visible
- **WHEN** the carousel is empty or every slide is hidden
- **THEN** `home-slides.json` is `[]` and publishing succeeds

#### Scenario: Deleting is an unpublished change
- **WHEN** everything is published and the admin then deletes a slide
- **THEN** the portal shows unpublished changes

### Requirement: Website shows the published carousel
The website's home page SHALL show the slides from `home-slides.json` in order, loading each photo from the CDN and using its caption as both the visible caption and the alt text. Photos SHALL be shown whole, never cropped or enlarged. The website SHALL NOT contain a built-in list of slides.

#### Scenario: Slides rendered
- **WHEN** `home-slides.json` lists 3 slides
- **THEN** the carousel shows those 3 in order, each image's source is `<DATA_BASE_URL>/<key>`, and the counter shows "01 / 03"

#### Scenario: Single slide
- **WHEN** only one slide is available
- **THEN** it is shown without dots, counter, arrows or autoplay

#### Scenario: While loading
- **WHEN** the home page is still loading its data, or is viewed as pre-rendered HTML
- **THEN** an empty frame the same height as the loaded carousel is shown, and the page heading is present

### Requirement: Website carousel fallback
The website SHALL show the bundled 2025/26 squad photo, with the caption "The 2025/26 squad", whenever it has no slide it can show. A problem with the carousel SHALL NOT stop the rest of the home page from loading.

#### Scenario: Empty list
- **WHEN** `home-slides.json` is `[]`
- **THEN** the squad photo is shown

#### Scenario: File can't be used
- **WHEN** `home-slides.json` returns an error or isn't a valid list of slides
- **THEN** the squad photo is shown and the rest of the home page loads normally

#### Scenario: One photo fails to load
- **WHEN** one of 3 slides' photos fails to load
- **THEN** that slide is dropped and the carousel continues with the other 2

#### Scenario: Every photo fails to load
- **WHEN** every slide's photo fails to load
- **THEN** the squad photo is shown

