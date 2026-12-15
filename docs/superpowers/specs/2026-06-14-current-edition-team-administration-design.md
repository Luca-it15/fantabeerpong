# Current Edition Team Administration Design

## Goal

Make player-created teams the only source of participants for the current
competition, remove manual team creation from the admin area, and let an admin
exclude and dissolve a current-edition team before the schedule is generated.

## Team Scope

Every team considered for the current competition must:

- have `competitionId` equal to the active competition ID;
- have status `complete`;
- contain two authenticated user members.

Teams from previous competitions, legacy admin-created teams, archived teams,
recruiting teams, and excluded teams are never offered as participants for the
current competition.

Historical teams remain stored and continue to support past competitions,
rankings, results, and Hall of Fame snapshots.

## Competition Participants

The setup flow no longer asks the admin to choose teams manually.

While the competition is still in `setup`, its participant IDs are derived from
complete teams belonging to that competition. A team that becomes complete is
included automatically. A team that is dissolved or excluded is removed.

The schedule generator reloads and validates the current eligible teams before
creating matches. This prevents stale `teamIds` from including a previous
edition or an unavailable team.

Once matches have been generated, the participant list is fixed for that
schedule. Team exclusion is no longer available.

## Admin Team Area

The admin `Squadre` tab remains available for consultation.

It shows teams for the active competition, grouped or labelled by status:

- recruiting;
- complete;
- excluded.

The manual team creation form and the legacy-player picker are removed. New
teams can only be created by authenticated player profiles through the normal
team workflow.

For an eligible current-edition team, the admin sees `Escludi e sciogli` only
when:

- the active competition is in `setup`;
- no schedule matches exist;
- the team is not already excluded or archived.

The action requires confirmation because it releases both players and cannot
restore their previous team membership automatically.

## Exclusion Transaction

Excluding a team is one atomic Firestore transaction or batch coordinated by
the client and protected by admin-only rules.

The operation:

1. verifies the requester is an admin;
2. verifies the team belongs to the active competition;
3. verifies the competition is in `setup`;
4. verifies that no matches exist for the competition;
5. removes the team ID from `competition.teamIds`;
6. sets the team status to `excluded`;
7. clears its active members and member snapshots while retaining the original
   team data needed for traceability;
8. stores `excludedAt`, `excludedBy`, and the former member snapshots;
9. sets `activeTeamId: null` for both players;
10. closes active membership records with `endReason: "team_excluded"`;
11. expires pending join requests related to the team and pending requests made
    by the released players;
12. deletes the active-edition team-name reservation.

The released users remain player profiles and may create a new team or request
to join another recruiting team immediately.

## Data Model

`TeamStatus` adds:

- `excluded`

Excluded teams retain:

- competition ID;
- team ID and name;
- image;
- owner ID at exclusion time;
- `formerMemberIds`;
- `formerMemberSnapshots`;
- `excludedAt`;
- `excludedBy`;
- prior competition usage flags.

Active `memberIds` and `memberSnapshots` become empty after exclusion so no user
continues to appear as an active member.

`TeamMembership.endReason` adds:

- `team_excluded`

## Rules

Firestore rules permit the exclusion batch only to an admin.

Rules verify:

- the team belongs to the active competition;
- the resulting status is `excluded`;
- active members are cleared;
- only the team's former members have their `activeTeamId` cleared;
- matching membership records are closed;
- the name reservation belongs to the excluded team;
- the competition is still in `setup`.

Ordinary players cannot set `excluded`, write exclusion audit fields, or clear
another user's membership.

## Error Handling

The UI shows specific Italian messages when:

- the competition is no longer in setup;
- the schedule has already been generated;
- the team belongs to another edition;
- the team is already excluded or archived;
- a player or membership changed concurrently.

The admin list refreshes from Firestore after the transaction succeeds.

## Testing

Tests cover:

- filtering eligible teams by active competition, complete status, and two
  authenticated members;
- ignoring legacy and previous-edition teams;
- automatic participant synchronization during setup;
- exclusion eligibility before and after schedule generation;
- exclusion payloads for team, users, memberships, requests, competition, and
  name reservation;
- Firestore rule contracts that restrict exclusion to admins;
- preservation of excluded-team audit data;
- released players becoming eligible for a new team.

