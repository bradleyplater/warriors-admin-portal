## MODIFIED Requirements

### Requirement: Seed dataset coverage
The seed dataset SHALL include 4 seasons, 1 team, and enough players and games to exercise every combination called out in the ticket's acceptance criteria: ~20 players covering every position, active and inactive players, at least one player with a nickname and one with a photo; ~10 games covering every game type, home and away location, bench penalties, goals with 0, 1, and 2 assists, every goal type including shootout, and both games with and without a netminder/Player of the Game/Warrior of the Game award.

#### Scenario: Position coverage
- **WHEN** the seeded `players` collection is inspected
- **THEN** every position (`Forward`, `Defence`, `Goaltender`) and at least one multi-position player are present, alongside active and inactive players and players with a nickname and a photo

#### Scenario: Game coverage
- **WHEN** the seeded `games` collection is inspected
- **THEN** every game type, both locations, bench penalties, goals with each assist count, every goal type including shootout, and games both with and without a netminder/award are present
