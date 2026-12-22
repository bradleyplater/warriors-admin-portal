## MODIFIED Requirements

### Requirement: Admin can create a player via a form
The system SHALL provide a form at `/players/new` capturing first name, surname, shirt number, one or more positions, an active flag, an optional nickname, and an optional photo upload, and SHALL create a new player document when the form is submitted with valid data. Photo upload, validation and storage are defined by the `player-photos` capability.

#### Scenario: Valid submission creates a player
- **WHEN** the form is submitted with a first name, surname, a shirt number between 1 and 99, at least one position, and no other active player using that number
- **THEN** a new player document is created and the admin is redirected to `/players`, where the new player appears in the roster list

#### Scenario: Optional fields may be omitted
- **WHEN** the form is submitted without a nickname and without a photo
- **THEN** the player is created successfully with those fields absent

#### Scenario: Active flag defaults to active
- **WHEN** the form is submitted without changing the active control
- **THEN** the created player has `active: true`

### Requirement: Admin can edit a player via a form
The system SHALL provide a form at `/players/[id]/edit`, pre-filled with that player's current field values, and SHALL update the player document when the form is submitted with valid data. The form SHALL cover the same fields — first name, surname, shirt number, positions, active flag, nickname, photo — with the same validation rules as the creation form. For the photo, the form SHALL show the current photo (if any) instead of pre-filling the file input, and SHALL offer a "Remove photo" option when one exists.

#### Scenario: Edit form is pre-filled with current values
- **WHEN** an admin opens `/players/[id]/edit` for an existing player
- **THEN** every text, number, checkbox and position field on the form is pre-filled with that player's current stored values, and the player's current photo is shown if they have one

#### Scenario: Valid submission updates the player
- **WHEN** the edit form is submitted with a valid change to any field
- **THEN** the player document is updated and the admin is redirected to `/players`, where the change is reflected

#### Scenario: Edit form applies the same field-level validation as creation
- **WHEN** the edit form is submitted with data that would be rejected on creation (e.g. a shirt number outside 1–99, or zero positions selected)
- **THEN** the submission is rejected with the same field-level error as the creation form would produce, and the player is not updated
