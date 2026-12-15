# Client Team Workflows Design

## Goal

Remove the unavailable Cloud Functions dependency from all player-team
operations, enforce case-insensitive team-name uniqueness within the active
competition, and guide players directly to team creation or search.

## Scope

This design covers:

- creating a team;
- requesting to join a recruiting team;
- cancelling a pending request;
- accepting or rejecting a request;
- leaving a team;
- deleting or archiving a team;
- resetting active team membership when a new edition starts;
- redirecting players to the team page.

Admin-created legacy tournament teams remain compatible with the existing
tournament code.

## Competition Ownership

Every player-created team stores `competitionId`.

Team discovery shows only teams belonging to the active competition. Teams from
completed editions remain stored for historical references but are never shown
as available teams for the new edition.

When the 10th edition is rolled into the 11th:

- every active 10th-edition player team becomes `archived`;
- its historical member snapshots remain unchanged;
- every affected user receives `activeTeamId: null`;
- pending team requests for the old edition become `expired`;
- the 11th edition starts with no active player teams.

## Team Name Uniqueness

Names are normalized by:

1. trimming leading and trailing whitespace;
2. replacing repeated whitespace with one space;
3. converting to Italian locale lowercase.

Uniqueness applies only inside one competition.

The application uses:

`competitions/{competitionId}/teamNames/{safeNameKey}`

The reservation document stores:

- `competitionId`;
- `teamId`;
- `name`;
- `nameNormalized`;
- `createdAt`.

`safeNameKey` is a deterministic safe identifier derived from the normalized
name and contains no Firestore path separators.

Team creation atomically creates both the team and its reservation. If the
reservation already exists, creation fails with a clear case-insensitive
duplicate-name error.

Deleting or archiving a team removes its reservation immediately. The same name
can then be reused in the same edition. A separate competition has a separate
reservation namespace and may use the same name at any time.

## Client Transactions

All operations use authenticated Firestore transactions or batches from the
web client.

### Create Team

The transaction verifies:

- the user profile exists;
- participation type is `player`;
- `activeTeamId` is empty;
- no pending join request exists for the user in the active competition;
- the name reservation does not exist.

It creates:

- a recruiting team with the owner as its only member;
- the name reservation;
- an active membership-history document;
- the user's `activeTeamId`.

### Join Requests

Creating a request verifies that:

- the requester is a player without an active team;
- the target team belongs to the active competition;
- the target team is recruiting;
- the requester has no pending request in that competition.

Accepting a request verifies that:

- the current user owns the target team;
- the request is still pending;
- the team still has one member;
- the candidate still has no active team.

Acceptance atomically completes the team, assigns the candidate, updates both
membership-history records, and expires conflicting pending requests.

### Leave and Delete

Leaving follows existing behavior:

- ownership passes to the remaining teammate;
- an unused empty team is deleted;
- a used empty team is archived.

When a team is deleted or archived, its active-edition name reservation is
removed. Historical team data stays available when archiving is required.

## Firestore Rules

Rules enforce:

- users may act only as themselves;
- player-created teams belong to the active competition;
- owners and members cannot be forged;
- teams contain at most two members;
- name reservations are created and removed only together with the matching
  team state;
- requests identify the authenticated requester or target owner;
- membership-history documents match the user and team involved.

Rules continue to allow admins to manage tournament data.

## Navigation

After first onboarding:

- `player` opens the `team` tab;
- `viewer` opens the tournament overview.

When a viewer changes to player in Settings, the app opens the `team` tab after
the profile update succeeds.

This navigation is driven by an explicit callback/state intent, not by a broad
effect that would repeatedly redirect existing players.

## Error Handling

The UI maps Firestore failures to clear messages for:

- duplicate team name;
- already in a team;
- pending request already present;
- team no longer recruiting;
- team full;
- candidate no longer available;
- owner-only actions;
- competition no longer active.

## Testing

Tests cover:

- whitespace and case normalization;
- deterministic safe reservation keys;
- duplicate-name detection within one competition;
- same-name availability across competitions;
- releasing a reservation after delete/archive;
- transaction decision helpers for create, join, leave, and acceptance;
- post-onboarding and post-settings navigation decisions;
- rollover cleanup payloads for teams, users, requests, and reservations.
