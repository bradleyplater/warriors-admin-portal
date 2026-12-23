## ADDED Requirements

### Requirement: History document
The system SHALL store the history timeline as a single `History` document holding an intro and a list of seasons, each with its events, as set out in design D1. A season SHALL appear at most once. A season SHALL have at most 20 events and at most 3 alternates, and the same player SHALL NOT be listed twice in its leadership. Every photo SHALL have alt text and a `.webp` key under `history/`. When the document does not exist, the timeline SHALL be treated as empty.

#### Scenario: Valid timeline passes
- **WHEN** a timeline with two different seasons, each with a captain, two alternates and three events, is validated
- **THEN** validation succeeds

#### Scenario: Captain listed as an alternate
- **WHEN** a season's captain is also one of its alternates
- **THEN** validation fails with an error on the alternates

#### Scenario: No document yet
- **WHEN** the timeline is read from a database with no `History` document
- **THEN** an empty intro and no seasons are returned

### Requirement: Event date source
Each event SHALL have a title and either a linked game or a typed date, never both. A typed-date event MAY have a date label of at most 12 characters that is shown instead of the date. Events SHALL be ordered newest first by the game's date and time or the typed date.

#### Scenario: Game and date together are rejected
- **WHEN** an event has both a game and a typed date
- **THEN** validation fails

#### Scenario: Neither game nor date
- **WHEN** an event has neither a game nor a typed date
- **THEN** validation fails

#### Scenario: Event with a label
- **WHEN** an event dated 2025-08-17 has the label "2025"
- **THEN** it is placed by 17 August 2025 and shows "2025"

### Requirement: Manage the intro
The portal SHALL provide a page at `/history`, linked from the shell navigation as "History", where the admin can edit the heading and intro text, and add, replace or remove the main photo.

#### Scenario: Edit the heading
- **WHEN** the admin changes the heading and saves
- **THEN** the new heading is stored and the portal shows unpublished changes

#### Scenario: Photo without alt text
- **WHEN** the admin uploads a main photo with no alt text
- **THEN** the form shows an error and nothing is stored in S3 or the database

### Requirement: Manage seasons on the timeline
The admin SHALL be able to add any existing season that is not yet on the timeline. A new season SHALL be hidden until "Show on website" is ticked. For each season the admin SHALL be able to edit the headline, visibility and leadership, and add, replace or remove its photo. Captain and alternates SHALL be chosen from existing players, including inactive ones; coach, assistant coach and manager SHALL be typed.

#### Scenario: Add a season
- **WHEN** the admin adds season 25/26
- **THEN** it appears on the timeline, marked "Hidden", and is no longer offered in "Add season"

#### Scenario: Former player as captain
- **WHEN** the admin picks an inactive player as captain of an earlier season
- **THEN** the season is saved with that captain

#### Scenario: Calculated details are read-only
- **WHEN** the admin opens a season's page
- **THEN** its record and MVPs are shown as they will be published, with no way to edit them there

### Requirement: Manage events
The admin SHALL be able to add, edit and delete a season's events. For an event about a game, the form SHALL offer only that season's games, each with its date, opponent, venue and score. Deleting SHALL ask for confirmation.

#### Scenario: Add an event about a game
- **WHEN** the admin picks the 13 June 2026 game, enters the title "Seven cup games, no defeats" and saves
- **THEN** the event is listed with that game's date and score, neither of which was typed

#### Scenario: Add another kind of event
- **WHEN** the admin chooses "Something else" and enters "Constitution adopted" dated 17 September 2026
- **THEN** the event is listed in date order with no score

#### Scenario: Missing title
- **WHEN** the admin saves an event with a blank title
- **THEN** the form shows an error, keeps what was typed and stores nothing

#### Scenario: Season is full
- **WHEN** a season has 20 events and another is added
- **THEN** it fails with a message giving the limit

#### Scenario: Delete an event
- **WHEN** the admin confirms deleting an event after a publish
- **THEN** the event is gone and the portal shows unpublished changes

#### Scenario: Edits from two tabs
- **WHEN** two tabs change different events at the same time
- **THEN** both changes are kept

### Requirement: History photos
History photos SHALL be processed like game photos: upright, metadata stripped, fitted inside 2400×1350 without cropping or enlarging, stored as WebP under `history/` with a new key for each upload. Replacing or removing a photo SHALL delete the old object only after the database no longer refers to it, and a failed delete SHALL NOT fail the admin's action.

#### Scenario: Replace a photo
- **WHEN** the admin replaces a season's photo
- **THEN** the season uses the new key and the old object is deleted

#### Scenario: Unsupported file
- **WHEN** the admin uploads a HEIC file
- **THEN** the form shows "Photo must be a JPEG, PNG or WebP image" and nothing is stored

#### Scenario: Preview outside the timeline
- **WHEN** a preview is requested for a key the timeline does not use
- **THEN** the response is 404

### Requirement: Publish history.json
Each publish SHALL generate `history.json` with the intro and the visible seasons, newest first, as set out in design D6. Records SHALL match `team.json`, and game dates, opponents, venues and scores SHALL match `results.json`. MVPs SHALL come only from announced awards evenings. Blank fields SHALL be omitted.

#### Scenario: Hidden season
- **WHEN** a season is hidden
- **THEN** nothing about it appears in `history.json`

#### Scenario: A game is corrected
- **WHEN** a linked game's score is corrected and the admin publishes, without touching the event
- **THEN** `history.json` has the corrected score

#### Scenario: Awards not announced
- **WHEN** a visible season's awards evening is a draft or shows categories only
- **THEN** that season has no MVPs in `history.json`

#### Scenario: Empty timeline
- **WHEN** there is no `History` document
- **THEN** `history.json` has an empty intro and no seasons, and the publish succeeds

#### Scenario: Linked game missing
- **WHEN** an event refers to a game that no longer exists
- **THEN** the publish fails with a message naming the season, the event and the game

### Requirement: Website history page
The website SHALL show the timeline at `/history`, linked in the navigation as "History", following the design in both kits: the intro with season links, then each season's headline, record, events, photo and leadership. The active season's record SHALL read "so far". Anything left blank SHALL be left out, with no placeholder.

#### Scenario: Game event
- **WHEN** a visitor views an event about a home game against Blackburn Renegades
- **THEN** it shows the date, title, "Blackburn Renegades, home." before the text, and the score, and links to the game report

#### Scenario: Jump to a season
- **WHEN** a visitor chooses "24/25", or opens `/history#s2425` directly
- **THEN** the page scrolls to that season with its heading clear of the sticky header

#### Scenario: Season with gaps
- **WHEN** a season has no coach, photo or MVP
- **THEN** those parts are absent and the rest of the season is laid out normally

#### Scenario: Phone
- **WHEN** the page is viewed at 390px wide
- **THEN** each season is a single column and the page does not scroll sideways

#### Scenario: Nothing to show
- **WHEN** `history.json` has no seasons
- **THEN** the page says the history is being written instead of showing an empty timeline
