# 11th Edition and Hall of Fame Design

## Goal

Move the application from the 10th to the 11th edition without losing any
historical data, and add a dedicated Hall of Fame page for completed editions.

## Edition Lifecycle

- The currently active competition becomes the completed `10th edition`.
- Its existing Firestore document and its `matches` and `fantasyTeams`
  subcollections remain in place and are not copied or deleted.
- A new `11th edition` competition is created and made active.
- The 11th edition copies the tournament format and scoring configuration from
  the 10th edition.
- The 11th edition starts in `setup` with no dates, participating teams, group
  assignments, schedule, results, fantasy rosters, or generated final stage.
- Existing users, players, real teams, memberships, profile links, and player
  statistics are preserved unchanged. Existing team status and
  `usedInCompetition` values continue to follow the rules already implemented.

## Historical Snapshot

A new top-level collection stores immutable snapshots:

`hallOfFame/{competitionId}`

Each document contains:

- `competitionId`
- `editionNumber`
- `competitionName`
- `completedAt`
- `beerPongPodium`
- `fantasyPodium`
- `createdAt`

The snapshot stores display data as values, not only document references, so a
future rename or profile change cannot alter published history.

### Beer Pong Podium

The Beer Pong podium contains:

- first place: the final winner;
- second place: the other finalist;
- third place: both eliminated semifinalists, tied for third.

Each entry stores placement, team ID, team name, team image URL, and snapshots
of both player names and profile images.

The final and semifinal results are derived from the last two knockout rounds.
For double-leg ties, the existing tournament series winner rules remain the
source of truth.

The transition is blocked with a clear error if the competition is not
completed or if the final and semifinal results cannot produce the podium.

### Fantasy Podium

The fantasy podium is generated from the existing final fantasy ranking and
stores the first three rows. Each entry stores placement, user ID, display name,
final points, captain team, and selected team snapshots.

The existing ranking order is authoritative. Equal point totals retain the
same deterministic ordering already produced by `buildFantasyRanking`.

The transition is blocked if fewer than three fantasy ranking entries exist,
because the approved Hall of Fame design requires a complete podium.

## Write Safety

The rollover is an explicit admin action and is idempotent:

- it refuses to run if `hallOfFame/{competitionId}` already exists;
- it refuses to create another 11th edition from the same source competition;
- it writes the Hall of Fame snapshot, updates the old competition metadata,
  creates the new competition, and changes `settings/main.activeCompetitionId`
  in one Firestore batch;
- it never rewrites or removes the old competition subcollections.

Hall of Fame documents are publicly readable. They can be created only by an
admin and cannot be updated or deleted from the client after creation.

## User Interface

The sidebar gains a permanent `Hall of Fame` item near the tournament links.
It opens a dedicated page, not an Overview section.

The page uses the site's existing palette, glass cards, typography, spacing,
buttons, and responsive breakpoints. It does not introduce a separate visual
theme.

For now the page displays one completed-edition card:

- `10th edition`;
- Beer Pong podium with first, second, and the two tied third-place teams;
- Fantasy podium with first, second, and third place and final points.

The active 11th edition never appears in the Hall of Fame. Future completed
editions appear automatically when their snapshots are created.

Empty state copy explains that no completed edition has been archived yet.

## Admin Flow

The competitions section of the admin panel includes a rollover action for the
active completed competition.

Before writing, the UI shows a confirmation summarizing that:

- the active competition will become the 10th edition;
- its matches, results, rankings, and fantasy teams will remain archived;
- an immutable Hall of Fame snapshot will be created;
- a clean 11th edition will become active.

After success, subscriptions naturally switch the application to the new
active competition and the Hall of Fame page shows the 10th edition snapshot.

## Error Handling

The admin receives specific messages for:

- competition not completed;
- missing final or semifinal results;
- incomplete fantasy podium;
- snapshot already created;
- target edition already created;
- Firestore write failure.

No partial transition is allowed.

## Testing

Unit tests cover:

- final winner and runner-up extraction;
- tied third place from both losing semifinalists;
- double-leg series resolution through existing rules;
- fantasy top-three snapshot generation;
- rejection of incomplete tournament data;
- construction of a clean 11th-edition draft from the 10th-edition settings;
- normalization of Hall of Fame Firestore data.

Service tests or focused integration tests cover idempotency and batch payload
construction without requiring production Firestore.

UI verification covers:

- sidebar navigation;
- completed-edition-only rendering;
- two distinct podiums;
- responsive presentation using the existing site colors.
