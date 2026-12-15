# Current Edition Team Administration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Use only complete profile-created teams from the active edition, remove admin team creation, and let admins exclude and dissolve a team before schedule generation.

**Architecture:** Pure domain helpers determine eligible teams and build exclusion decisions. `teamService.ts` performs the admin exclusion transaction, while `tournamentService.ts` reloads eligible teams before schedule generation. The admin UI becomes read-only except for the guarded exclusion action, and Firestore rules reserve exclusion writes for admins.

**Tech Stack:** React 19, TypeScript, Firebase Auth/Firestore, Vitest, Firebase Hosting.

---

### Task 1: Current-Edition Team Domain Rules

**Files:**
- Modify: `src/types/teams.ts`
- Modify: `src/types/domain.ts`
- Modify: `src/domain/teams/teamRules.ts`
- Test: `src/domain/teams/teamRules.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests proving that:

```ts
getEligibleCompetitionTeams(teams, "edition-11")
```

returns only teams with matching `competitionId`, status `complete`, two
non-empty authenticated `memberIds`, and two member snapshots with `userId`.

Add tests proving:

```ts
canExcludeTeam({
  competitionStage: "setup",
  matchCount: 0,
  teamCompetitionId: "edition-11",
  activeCompetitionId: "edition-11",
  teamStatus: "complete"
})
```

is allowed, while generated matches, another edition, `archived`, or `excluded`
are rejected with stable reason codes.

- [ ] **Step 2: Run the focused tests**

Run:

```powershell
npm.cmd test -- src/domain/teams/teamRules.test.ts
```

Expected: FAIL because the helpers and `excluded` status do not exist.

- [ ] **Step 3: Implement minimal domain types and helpers**

Add:

```ts
export type TeamStatus = "recruiting" | "complete" | "archived" | "excluded";
```

Extend team data with `competitionId`, `formerMemberIds`,
`formerMemberSnapshots`, `excludedAt`, and `excludedBy`. Add pure
`getEligibleCompetitionTeams` and `canExcludeTeam` helpers.

- [ ] **Step 4: Run the focused tests**

Expected: PASS.

### Task 2: Normalize Current and Excluded Teams

**Files:**
- Modify: `src/services/mappers/tournamentMappers.ts`
- Test: `src/services/mappers/tournamentMappers.test.ts`

- [ ] **Step 1: Write failing mapper tests**

Verify `normalizeTeamData` preserves:

```ts
competitionId
memberIds
memberSnapshots
status: "excluded"
formerMemberIds
formerMemberSnapshots
excludedAt
excludedBy
```

and still maps member snapshots into tournament-facing player summaries.

- [ ] **Step 2: Run the mapper tests**

Run:

```powershell
npm.cmd test -- src/services/mappers/tournamentMappers.test.ts
```

Expected: FAIL because current normalization drops edition and exclusion fields.

- [ ] **Step 3: Extend normalization**

Preserve the fields without changing legacy historical-team normalization.

- [ ] **Step 4: Run the mapper tests**

Expected: PASS.

### Task 3: Admin Exclusion Transaction

**Files:**
- Modify: `src/domain/teams/teamRules.ts`
- Test: `src/domain/teams/teamRules.test.ts`
- Modify: `src/services/teamService.ts`

- [ ] **Step 1: Write failing exclusion-decision tests**

Add a pure builder that receives the team, competition and pending requests and
returns:

```ts
{
  formerMemberIds,
  formerMemberSnapshots,
  nextCompetitionTeamIds,
  membershipIds,
  requestIdsToExpire
}
```

Verify both released users, all related pending requests, and only the target
team are selected.

- [ ] **Step 2: Run the domain tests**

Expected: FAIL because the exclusion builder does not exist.

- [ ] **Step 3: Implement the pure builder**

Keep Firestore references and timestamps out of the helper.

- [ ] **Step 4: Run the domain tests**

Expected: PASS.

- [ ] **Step 5: Implement `teamCommands.exclude`**

The command must:

1. require an authenticated admin profile;
2. read team, competition, match documents, members, memberships, related
   pending requests, and name reservation;
3. reject non-setup competitions or any existing matches;
4. set status `excluded`, preserve former members and audit data, and clear
   active members;
5. clear both users' `activeTeamId`;
6. close memberships with `team_excluded`;
7. expire related requests;
8. remove the team from `competition.teamIds`;
9. delete the name reservation.

Use a transaction for decision-critical documents and a batch only if all
documents have already been validated.

### Task 4: Firestore Rule Contract

**Files:**
- Modify: `firestore.rules`
- Modify: `src/domain/teams/firestoreRules.test.ts`

- [ ] **Step 1: Write failing rule-contract tests**

Check that the rules:

- include `excluded` as a valid status;
- restrict setting `excluded` to `isAdmin()`;
- permit admin updates to users, memberships, requests, competition and name
  reservation in the exclusion operation;
- do not grant ordinary players the exclusion path.

- [ ] **Step 2: Run the focused test**

Run:

```powershell
npm.cmd test -- src/domain/teams/firestoreRules.test.ts
```

Expected: FAIL on missing exclusion rule clauses.

- [ ] **Step 3: Update Firestore rules**

Keep existing player create/join/leave permissions unchanged. Add explicit
admin-only handling for `excluded` and preserve immutable ownership and
competition identifiers.

- [ ] **Step 4: Run the focused test**

Expected: PASS.

### Task 5: Automatic Competition Participants

**Files:**
- Modify: `src/services/tournamentService.ts`
- Modify: `src/App.tsx`
- Test: `src/domain/teams/teamRules.test.ts`

- [ ] **Step 1: Write failing eligibility tests**

Cover previous-edition teams, legacy teams without `competitionId`, recruiting,
archived, excluded, incomplete member lists and valid complete teams.

- [ ] **Step 2: Run the domain tests**

Expected: FAIL until all eligibility constraints are implemented.

- [ ] **Step 3: Synchronize setup participants**

Before saving setup competition data and immediately before generating a
schedule, query teams and compute:

```ts
const eligibleTeams = getEligibleCompetitionTeams(allTeams, competitionId);
const teamIds = eligibleTeams.map((team) => team.id);
```

Persist those IDs and sanitize group assignments against them. Reject schedule
generation if no eligible teams exist or tournament validation fails.

- [ ] **Step 4: Remove manual team selection state**

Delete the `teamIds` checkbox branch from `toggleTeamSelection`. The competition
wizard's team step becomes a read-only summary of automatically eligible teams.

- [ ] **Step 5: Run root tests**

Run:

```powershell
npm.cmd test
```

Expected: PASS.

### Task 6: Read-Only Admin Team UI

**Files:**
- Rewrite: `src/features/admin/TeamsAdminPage.tsx`
- Modify: `src/components/app/AdminTabContent.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Remove manual creation props and handlers**

Delete `teamForm`, `setTeamForm`, `handleSaveTeam`, player selection, and legacy
`deleteTeamAction` from the admin team page contract and its parent props.

- [ ] **Step 2: Render active-edition consultation**

Show only teams whose `competitionId` matches the active competition. Label
`recruiting`, `complete`, and `excluded`; show current or former members.

- [ ] **Step 3: Add guarded exclusion action**

Show `Escludi e sciogli` only when `canExcludeTeam` allows it. Confirm with:

```text
La squadra verrà esclusa e i giocatori saranno liberati. Vuoi continuare?
```

Call `teamCommands.exclude` through `runAction` and show a specific success
message.

- [ ] **Step 4: Keep competition wizard read-only**

Replace checkboxes with current eligible team cards and explanatory text that
teams are populated from authenticated player profiles.

### Task 7: Verification and Production Deployment

**Files:**
- Verify all modified files

- [ ] **Step 1: Run all tests**

```powershell
npm.cmd test
Push-Location functions
npm.cmd test
Pop-Location
```

Expected: all root and function tests pass.

- [ ] **Step 2: Build frontend and backend**

```powershell
npm.cmd run build
Push-Location functions
npm.cmd run build
Pop-Location
```

Expected: both builds exit successfully.

- [ ] **Step 3: Deploy Hosting and Firestore rules after explicit approval**

```powershell
firebase deploy --only hosting,firestore:rules --project fantabeerpong
```

Cloud Functions are not required for this workflow. Do not deploy Functions
while the project remains outside the Blaze plan.

- [ ] **Step 4: Verify production behavior**

Confirm:

- old-edition teams are absent from setup and admin active-team lists;
- admin cannot create teams manually;
- current complete teams appear automatically;
- exclusion is available before schedule generation;
- exclusion frees both players and preserves an excluded audit record;
- exclusion is unavailable after matches exist.

## Repository Note

This workspace is not a Git repository, so commit steps cannot be executed.

