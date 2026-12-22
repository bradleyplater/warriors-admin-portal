## ADDED Requirements

### Requirement: Upload a player photo from the player forms
The player create form (`/players/new`) and edit form (`/players/[id]/edit`) SHALL each include an optional photo file input. Submitting a form with a valid file SHALL process the photo, store it in S3 under `players/<playerId>/photo-<epochMillis>.webp`, and set the player's `photo.key` to that key. Submitting with the file input left empty SHALL leave the player's photo unchanged. A failed photo upload on the create form SHALL NOT leave a player document behind.

#### Scenario: Create a player with a photo
- **WHEN** the admin submits the create form with valid player fields and a valid JPEG
- **THEN** the player is created, its `photo.key` is `players/<new id>/photo-<epochMillis>.webp`, and that processed WebP object exists in S3

#### Scenario: Create a player without a photo
- **WHEN** the admin submits the create form with the photo input empty
- **THEN** the player is created with no `photo` field and nothing is written to S3

#### Scenario: Edit without choosing a file keeps the photo
- **WHEN** a player has a photo and the admin saves the edit form with the photo input empty
- **THEN** the player's `photo` is unchanged

#### Scenario: Invalid player fields write nothing to S3
- **WHEN** the create or edit form is submitted with a valid photo but an invalid shirt number
- **THEN** the form shows the shirt-number error and no object is written to S3

#### Scenario: Upload failure on create removes the new player
- **WHEN** the player document is created but storing the photo in S3 fails
- **THEN** the new player document is deleted and the admin sees an error, so retrying cannot create a duplicate

### Requirement: Replace and remove a player photo
Uploading a photo for a player who already has one SHALL store it under a fresh key, point the player at the new key, and only then delete the old object. The edit form SHALL offer a "Remove photo" option when the player has a photo; saving with it selected SHALL unset `photo` and then delete the object. Adding, replacing or removing a photo SHALL update the player's `updatedAt`.

#### Scenario: Replace a photo
- **WHEN** a player with photo key `players/PLR000001/photo-1.webp` is saved with a new file
- **THEN** the player's key is a new `players/PLR000001/photo-<epochMillis>.webp`, the new object exists, and `players/PLR000001/photo-1.webp` has been deleted

#### Scenario: Replacement failure keeps the old photo
- **WHEN** a replacement is uploaded but updating the player document fails
- **THEN** the player still points at the old key, the old object still exists, and the newly uploaded object is deleted

#### Scenario: Remove a photo
- **WHEN** the admin ticks "Remove photo" and saves
- **THEN** the player has no `photo` field and the old object has been deleted

#### Scenario: Photo change shows as unpublished
- **WHEN** a player's photo is added, replaced or removed
- **THEN** the player's `updatedAt` changes, so the portal shows unpublished changes

### Requirement: Validate and process player photo files
Before anything is written, the system SHALL accept only JPEG, PNG and WebP files, deciding the type by decoding the file rather than from its name or the browser-reported type. Files SHALL be no larger than 25 MB and images no larger than 50 megapixels. Accepted photos SHALL have their EXIF rotation applied, all metadata removed, colours converted to sRGB, be scaled down to fit inside 1200×1200 without cropping or enlarging, and be encoded as WebP.

#### Scenario: Large photo is scaled down without cropping
- **WHEN** the admin uploads a 5568×3712 JPEG
- **THEN** the stored WebP is 1200×800

#### Scenario: Small photo is not enlarged
- **WHEN** the admin uploads a 570×426 JPEG
- **THEN** the stored WebP is 570×426

#### Scenario: Location data is stripped
- **WHEN** the admin uploads a JPEG containing GPS EXIF data
- **THEN** the stored WebP contains no EXIF metadata

#### Scenario: Unsupported format is rejected
- **WHEN** the admin uploads a HEIC, GIF or non-image file
- **THEN** the form shows "Photo must be a JPEG, PNG or WebP image" on the photo field and nothing is stored

#### Scenario: Oversize file is rejected
- **WHEN** the admin uploads a 30 MB JPEG
- **THEN** the form shows "Photo must be 25 MB or smaller" on the photo field and nothing is stored

### Requirement: Preview a player photo in the portal
The portal SHALL serve a player's current photo at `/players/[id]/photo`, read from S3 using the key stored on the player, with content type `image/webp`, `X-Content-Type-Options: nosniff`, and private immutable caching. The route SHALL return 404 when the player does not exist, has no photo, or the object is missing. The edit form SHALL show the current photo through this route, linked with the key as a cache-busting query parameter.

#### Scenario: Photo preview served
- **WHEN** a player has a photo and `/players/<id>/photo` is requested
- **THEN** the response is 200 with the WebP bytes and `Content-Type: image/webp`

#### Scenario: No photo returns 404
- **WHEN** a player has no photo and `/players/<id>/photo` is requested
- **THEN** the response is 404

### Requirement: Publish player photo keys
`players.json` SHALL include, for each player with a photo, a `photo` field holding the S3 key, and SHALL omit the field for players without one. The key SHALL be published as a bare key, not a URL; the website resolves it through the CDN.

#### Scenario: Player with a photo
- **WHEN** a player has `photo.key` `players/PLR000001/photo-1761500000000.webp` and the site is published
- **THEN** that player's `players.json` entry has `"photo": "players/PLR000001/photo-1761500000000.webp"`

#### Scenario: Player without a photo
- **WHEN** a player has no photo and the site is published
- **THEN** that player's `players.json` entry has no `photo` field

### Requirement: Import the website's bundled player photos
A one-off script SHALL import the photos bundled in the website repo (`public/images/players/<playerId>.jpg`). It SHALL run as a dry run by default, listing for each file the matching player, whether that player already has a photo, and the processed dimensions, and writing nothing. With an explicit apply flag it SHALL process and upload each file through the same pipeline and set the player's `photo`. Files whose name matches no player SHALL be reported and skipped, and players that already have a photo SHALL be skipped, so re-running is safe.

#### Scenario: Dry run writes nothing
- **WHEN** the script is run without the apply flag
- **THEN** it prints one line per file with its player and planned result, and no S3 object or player document changes

#### Scenario: Apply imports photos
- **WHEN** the script is run with the apply flag and a file `PLR026982.jpg` matches a player without a photo
- **THEN** that player gets a `photo.key` under `players/PLR026982/` and the processed object exists in S3

#### Scenario: Unknown and already-imported files are skipped
- **WHEN** a file's name matches no player, or its player already has a photo
- **THEN** the script reports it as skipped and changes nothing for it
