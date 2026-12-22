## MODIFIED Requirements

### Requirement: Player schema and validation
The system SHALL provide a Zod schema for `Player` enforcing number range, non-empty positions, and optional fields (`nickname`, `photo`) from `docs/03-data-model.md`. `number` SHALL be required for active players and optional for inactive players, and whenever `number` is present it SHALL be an integer from 1 to 99 regardless of the player's `active` flag. Uniqueness of `number` among active players is explicitly NOT enforced by this schema. `photo` is an object `{ key }` where `key` is a bare S3 object key (not a URL), so that stored documents remain portable across environments with different S3 hosts/buckets. The key SHALL match `players/<the player's _id>/<name>.webp`. The schema SHALL NOT accept an `imagePath` field.

#### Scenario: Valid player passes
- **WHEN** a document with `number: 42`, `positions: ["Forward"]`, and required identity fields is validated
- **THEN** validation succeeds

#### Scenario: Number out of range is rejected
- **WHEN** a document's `number` is `0` or `100` or higher
- **THEN** validation fails with a field-level error on `number`

#### Scenario: Out-of-range number is rejected for an inactive player too
- **WHEN** a document with `active: false` has `number: 134`
- **THEN** validation fails with a field-level error on `number`

#### Scenario: Active player without a number is rejected
- **WHEN** a document with `active: true` has no `number`
- **THEN** validation fails with a field-level error on `number`

#### Scenario: Inactive player without a number passes
- **WHEN** a document with `active: false` has no `number` and is otherwise valid
- **THEN** validation succeeds

#### Scenario: Empty positions array is rejected
- **WHEN** a document's `positions` array is empty
- **THEN** validation fails with a field-level error on `positions`

#### Scenario: Schema does not check number uniqueness
- **WHEN** two separate documents both validated independently share the same `number`
- **THEN** both validate successfully in isolation (uniqueness is enforced elsewhere, not by this schema)

#### Scenario: Valid photo key passes
- **WHEN** player `PLR000001` has `photo: { key: "players/PLR000001/photo-1761500000000.webp" }`
- **THEN** validation succeeds

#### Scenario: Photo key belonging to another player is rejected
- **WHEN** player `PLR000001` has `photo: { key: "players/PLR000002/photo-1.webp" }`
- **THEN** validation fails with a field-level error on `photo.key`

#### Scenario: Non-WebP photo key is rejected
- **WHEN** a player's photo key ends in `.jpg`
- **THEN** validation fails with a field-level error on `photo.key`

#### Scenario: Legacy imagePath is not part of the schema
- **WHEN** a player document is parsed that still carries `imagePath: "plr100010.jpg"`
- **THEN** the parsed player has no `imagePath` field
