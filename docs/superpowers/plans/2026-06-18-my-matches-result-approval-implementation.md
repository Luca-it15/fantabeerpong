# My Matches Result Approval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a player-specific `Le tue partite` page where team members propose results, opponents approve or reject them, and admin/marker results remain immediately official.

**Architecture:** Keep official match fields as the single source of truth for calendar, rankings, and bracket advancement. Put proposal, approval, rejection, notification, and official-result application behind callable Cloud Functions using Firestore transactions; expose read-only subscriptions and a focused React page on the client.

**Tech Stack:** React 19, TypeScript, Firebase Auth, Firestore, Cloud Functions v2 callable functions, Vitest, existing tournament and team data model.

---

## File map

- Create `functions/src/matchResultRules.ts`: pure authorization, validation, proposal-state, and notification-recipient rules.
- Create `functions/src/matchResultRules.test.ts`: TDD coverage for all player/admin result rules.
- Create `functions/src/matchResultEngine.ts`: server-side official result application, bracket advancement, history, and proposal superseding.
- Create `functions/src/matchResultFunctions.ts`: callable functions for propose, approve, reject, and direct official save.
- Modify `functions/src/index.ts`: export the new callable functions.
- Modify `functions/src/errors.ts` only if a new typed error helper is needed; otherwise reuse `appError`.
- Modify `functions/src/matchStatsFunctions.ts`: require an official match before statistics can be saved.
- Create `src/types/matchResults.ts`: client types for proposals, history, notifications, and page rows.
- Create `src/domain/matches/myMatches.ts`: pure client selectors and page-state grouping.
- Create `src/domain/matches/myMatches.test.ts`: visibility, filtering, badge, and state tests.
- Create `src/services/matchResultService.ts`: callable wrappers and read-only subscriptions.
- Create `src/features/matches/MyMatchesPage.tsx`: filtered player page and rejection dialog.
- Create `src/features/matches/MyMatchesPage.test.ts`: server-rendered component-state tests without new dependencies.
- Modify `src/components/app/AppSidebar.tsx`: route and approval badge.
- Modify `src/App.tsx`: subscriptions, route visibility, handlers, and admin/marker official save migration.
- Modify `src/components/app/TournamentTabContent.tsx`, `src/components/KnockoutBracket.tsx`, and `src/components/ShotoutBoard.tsx` only as required to route admin/marker saves through the new callable.
- Modify `src/services/tournamentService.ts`: remove or stop exporting the client-side official-result writer after migration.
- Modify `src/services/callableService.ts`: add user-facing match proposal error messages.
- Modify `src/styles.css`: scoped `my-matches-*` styles.
- Modify `src/features/help/HelpPage.tsx`: add concise workflow guidance.
- Modify `firestore.rules`: read-only access to proposals/history/notifications and deny client writes.
- Modify `src/domain/teams/firestoreRules.test.ts`: assert the new write restrictions.

### Task 1: Pure server-side proposal and authorization rules

**Files:**
- Create: `functions/src/matchResultRules.ts`
- Test: `functions/src/matchResultRules.test.ts`

- [ ] **Step 1: Write failing tests for score validation**

Define:

```ts
export type ResultInput = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
};
```

Test that equal scores, negative scores, a winner outside the match, and a winner with the lower score return explicit `match/*` error codes. Test a valid result returns no error.

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
Set-Location functions
npm.cmd test -- src/matchResultRules.test.ts
```

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `validateOfficialResultInput`**

Return one of:

```ts
type ResultValidationCode =
  | "match/invalid-score"
  | "match/tied-score"
  | "match/invalid-winner"
  | "match/winner-score-mismatch";
```

Use the same winner/score semantics currently enforced by `saveMatchResult`.

- [ ] **Step 4: Add failing membership and resolution tests**

Test pure functions:

```ts
getUserTeamForMatch(userId, homeMemberIds, awayMemberIds)
canProposeResult(...)
canResolveProposal(...)
normalizeRejectionReason(...)
```

Required behavior:

- a home or away member can propose;
- an unrelated user cannot;
- the proposer teammate cannot approve;
- an opponent can approve or reject;
- admin/marker are handled by the direct-save path, not player approval;
- rejection reasons shorter than 3 or longer than 500 characters are rejected;
- whitespace is normalized.

- [ ] **Step 5: Add failing notification recipient tests**

Test `getOpponentNotificationRecipients(proposerTeamId, homeTeam, awayTeam)` returns only the opposite team's registered `memberIds`, deduplicated and excluding null/empty IDs.

- [ ] **Step 6: Implement the minimal rule functions**

Export narrow, pure functions with no Firebase imports.

- [ ] **Step 7: Run tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/matchResultRules.test.ts
```

Expected: all Task 1 tests PASS.

### Task 2: Server-side official result engine

**Files:**
- Create: `functions/src/matchResultEngine.ts`
- Create: `functions/src/matchResultEngine.test.ts`

- [ ] **Step 1: Write failing tests for official result transitions**

Use plain objects to test:

- official result fields are populated;
- `resultVersion` increments;
- source and actor fields are recorded;
- a pending proposal becomes `superseded` on direct admin/marker save;
- correcting a completed result produces a history snapshot containing old and new result values.

- [ ] **Step 2: Write failing knockout advancement tests**

Port representative cases from `src/utils/tournament.test.ts`:

- completed knockout match fills the correct `nextMatchId` slot;
- changing a corrected result removes the previous advancing team and installs the new winner;
- unresolved future matches remain unassigned.

- [ ] **Step 3: Implement pure state transition helpers**

Create:

```ts
buildOfficialMatchState(...)
buildResultHistoryEntry(...)
resolveServerKnockoutAdvancement(...)
```

Do not import browser-side Firebase services. Copy only the deterministic tournament logic required by the engine and retain matching tests.

- [ ] **Step 4: Add group/final-stage synchronization tests**

Test the same group-completion and qualified knockout hydration behavior used by the existing client service. The engine must return:

```ts
{
  matches: MatchLike[];
  competitionPatch: Record<string, unknown> | null;
}
```

- [ ] **Step 5: Implement `applyOfficialResultState`**

The function takes current settings, all matches, normalized teams, result input, actor, source, and optional proposal. It returns the complete next match state, competition patch, proposal patch, and history entry.

- [ ] **Step 6: Run targeted functions tests**

Run:

```powershell
npm.cmd test -- src/matchResultEngine.test.ts
```

Expected: PASS.

### Task 3: Callable functions and Firestore transactions

**Files:**
- Create: `functions/src/matchResultFunctions.ts`
- Create: `functions/src/matchResultFunctions.test.ts`
- Modify: `functions/src/index.ts`

- [ ] **Step 1: Extract transaction-independent request validation**

Create testable functions for parsing:

```ts
parseProposeResultRequest(data)
parseResolveResultRequest(data)
parseDirectResultRequest(data)
```

Reject missing IDs, non-integer scores, invalid winner IDs, and invalid rejection reasons.

- [ ] **Step 2: Implement `proposeMatchResult`**

Inside a Firestore transaction:

1. load profile, match, home team, away team, and current active proposal;
2. verify both teams are assigned and the match is not `shotout`;
3. verify membership and no official result;
4. verify no pending proposal;
5. create the next attempt document;
6. set `activeResultProposalId` and `resultProposalStatus: "pending"` on the match;
7. create deterministic opponent notifications using ID `${proposalId}_${userId}`.

Return `{ ok: true, proposalId }`.

- [ ] **Step 3: Implement `approveMatchResult`**

Inside one transaction, re-read proposal and match, validate opponent membership, call the official result engine, write all resulting matches and competition patch, mark proposal approved, resolve related notifications, and return `{ ok: true, resultVersion }`.

- [ ] **Step 4: Implement `rejectMatchResult`**

Inside one transaction, validate opponent membership and reason, mark proposal rejected, clear active proposal fields from the match, and resolve notifications.

- [ ] **Step 5: Implement `saveOfficialMatchResult`**

Require `securityRole` admin or marker. Apply the engine immediately, supersede a pending proposal, write history on correction, and record source from the role.

- [ ] **Step 6: Export all callables**

Add to `functions/src/index.ts`:

```ts
export {
  approveMatchResult,
  proposeMatchResult,
  rejectMatchResult,
  saveOfficialMatchResult
} from "./matchResultFunctions.js";
```

- [ ] **Step 7: Verify functions**

Run:

```powershell
Set-Location functions
npm.cmd test
npm.cmd run build
```

Expected: all functions tests and TypeScript build PASS.

### Task 4: Statistics and Firestore security

**Files:**
- Modify: `functions/src/matchStatsFunctions.ts`
- Modify: `firestore.rules`
- Modify: `src/domain/teams/firestoreRules.test.ts`

- [ ] **Step 1: Add failing statistics precondition test**

Extract a pure predicate or validator proving statistics are rejected unless:

```ts
match.status === "completed"
&& match.winnerTeamId
&& Number.isFinite(match.homeScore)
&& Number.isFinite(match.awayScore)
```

- [ ] **Step 2: Enforce official-result prerequisite**

In `saveMatchStats`, reject non-official matches with `match/result-not-official`.

- [ ] **Step 3: Add failing Firestore rule assertions**

Assert rules contain:

- proposal/history reads only for admin/marker or users belonging to one of the match teams;
- proposal/history writes denied to clients;
- notification reads limited to `isSelf(userId)` or admin;
- notification writes denied to clients;
- match writes remain admin/marker only.

- [ ] **Step 4: Add the rules**

Under each match:

```rules
match /resultProposals/{proposalId} { ... }
match /resultHistory/{historyId} { ... }
```

Under users:

```rules
match /notifications/{notificationId} { ... }
```

Use helper functions that resolve match team IDs and team membership. Do not grant player write access to matches or proposals.

- [ ] **Step 5: Run rules and functions tests**

Run root tests and functions tests.

### Task 5: Client types, selectors, and service layer

**Files:**
- Create: `src/types/matchResults.ts`
- Create: `src/domain/matches/myMatches.ts`
- Create: `src/domain/matches/myMatches.test.ts`
- Create: `src/services/matchResultService.ts`
- Modify: `src/services/callableService.ts`

- [ ] **Step 1: Define client types**

Include:

```ts
export type MatchResultProposalStatus = "pending" | "approved" | "rejected" | "superseded";
export interface MatchResultProposal { ... }
export interface MatchNotification { ... }
export type MyMatchFilter = "play" | "approve" | "completed";
```

Use fields from the approved spec exactly.

- [ ] **Step 2: Write failing selector tests**

Test:

- only matches involving the user's active team are returned;
- both team IDs must exist;
- unknown knockout opponents are excluded;
- pending opponent proposals enter `approve`;
- own pending proposal remains under `play` with waiting state;
- completed matches enter `completed`;
- rejected history is retained;
- badge count equals only resolvable pending proposals.

- [ ] **Step 3: Implement pure selectors**

Export:

```ts
canShowMyMatchesTab(...)
buildMyMatchRows(...)
countPendingApprovals(...)
```

- [ ] **Step 4: Implement callable wrappers**

Add:

```ts
proposeMatchResult(input)
approveMatchResult(input)
rejectMatchResult(input)
saveOfficialMatchResult(input)
```

- [ ] **Step 5: Implement subscriptions**

Subscribe only when competition, team, and user exist:

- proposals for relevant assigned matches;
- current user's notifications;
- optional result histories for relevant matches.

Normalize timestamps and unsubscribe cleanly.

- [ ] **Step 6: Add callable error messages**

Map all new `match/*` app codes to concise Italian messages.

- [ ] **Step 7: Run root targeted tests**

Run:

```powershell
npm.cmd test -- src/domain/matches/myMatches.test.ts src/services/callableService.test.ts
```

Expected: PASS.

### Task 6: `Le tue partite` UI

**Files:**
- Create: `src/features/matches/MyMatchesPage.tsx`
- Create: `src/features/matches/MyMatchesPage.test.ts`
- Modify: `src/styles.css`

- [ ] **Step 1: Write failing server-render tests**

Using `react-dom/server`, verify:

- three filters and counts;
- proposal form in `Da giocare`;
- waiting state for the user's own pending proposal;
- Approva/Rifiuta only for opponent proposal;
- rejection reason dialog;
- completed result and rejected history;
- loading and empty states.

- [ ] **Step 2: Implement the page contract**

Props:

```ts
type MyMatchesPageProps = {
  rows: MyMatchRow[];
  activeFilter: MyMatchFilter;
  loading: boolean;
  busyAction: string | null;
  onFilterChange: (filter: MyMatchFilter) => void;
  onPropose: (...) => void;
  onApprove: (...) => void;
  onReject: (...) => void;
};
```

- [ ] **Step 3: Implement proposal entry**

Use numeric inputs and winner selection. Validate client-side for immediate feedback, while treating server validation as authoritative.

- [ ] **Step 4: Implement rejection dialog**

Require 3–500 normalized characters. On close, restore focus to the originating match card.

- [ ] **Step 5: Add scoped responsive styles**

Add only `.my-matches-*` classes. On mobile use one-column cards and full-width actions.

- [ ] **Step 6: Run component tests and build**

Expected: tests and build PASS.

### Task 7: Navigation, badge, subscriptions, and player actions

**Files:**
- Modify: `src/components/app/AppSidebar.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Add route and sidebar badge**

Add `"my-matches"` to `AppTab`.

Add sidebar props:

```ts
showMyMatches: boolean;
myMatchesApprovalCount: number;
```

Render `Le tue partite` near `Calendario`, only when visible. Badge accessible name: `${count} risultati da approvare`.

- [ ] **Step 2: Add App subscriptions and selectors**

Derive the user's active competition team from `memberIds`, not only `profile.activeTeamId`, and ensure it is included in competition team IDs.

Subscribe to proposals, notifications, and histories. Build rows with `buildMyMatchRows`.

- [ ] **Step 3: Add action handlers**

Implement `handleProposeResult`, `handleApproveResult`, and `handleRejectResult` using `runAction`, contextual action keys, success feedback, and no optimistic official result mutation.

- [ ] **Step 4: Render the page**

Keep all official calendar and bracket rendering driven by the existing `matches` subscription. Once approval updates Firestore, the main views update automatically.

- [ ] **Step 5: Guard route visibility changes**

If the user leaves the team or calendar disappears while on `my-matches`, navigate to tournament overview.

- [ ] **Step 6: Run full root tests and build**

Expected: PASS.

### Task 8: Migrate admin and marker official result saving

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/services/tournamentService.ts`
- Modify: `src/components/app/TournamentTabContent.tsx` only if labels need clarification

- [ ] **Step 1: Replace direct client match writes**

Change `handleResultSave` and `handleResultWithStats` to call `saveOfficialMatchResult`.

The result callable must complete before optional `saveMatchStats`.

- [ ] **Step 2: Preserve shoutout behavior**

Individual shoutout remains admin/marker-only. Route it through the official callable with a dedicated `stage === "shotout"` branch validated server-side.

- [ ] **Step 3: Remove obsolete client writer**

After all usages are migrated, remove `saveMatchResult` from `tournamentService.ts`. Keep read subscriptions and unrelated tournament administration unchanged.

- [ ] **Step 4: Verify correction and superseding behavior**

Add tests proving direct save:

- needs no player approval;
- supersedes pending proposal;
- records admin/marker source;
- creates history when replacing an official result.

- [ ] **Step 5: Run root and functions suites**

Expected: both PASS.

### Task 9: Help, full verification, and deployment

**Files:**
- Modify: `src/features/help/HelpPage.tsx`

- [ ] **Step 1: Add concise help entries**

Explain:

- `Le tue partite` appears after calendar generation;
- one player proposes;
- one opponent approves;
- rejection requires a reason;
- admin/marker results are immediately official.

- [ ] **Step 2: Run fresh verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
Set-Location functions
npm.cmd test
npm.cmd run build
```

Expected: all commands exit 0.

- [ ] **Step 3: Verify Firestore rules and callable exports**

Confirm compiled `functions/lib/index.js` exports all four callables and root rules tests pass.

- [ ] **Step 4: Perform browser verification**

Use accounts or controlled fixtures for:

- proposer team member;
- opponent team member;
- teammate of proposer;
- unrelated player/viewer;
- marker/admin.

Verify proposal, badge, approval, rejection with reason, retry, direct override, completed calendar update, bracket advancement, and mobile layout.

- [ ] **Step 5: Deploy all changed Firebase surfaces**

After successful verification:

```powershell
& 'C:\Users\Luca\AppData\Roaming\npm\firebase.cmd' deploy --only hosting,functions,firestore:rules --project fantabeerpong
```

Expected: Hosting, Functions, and Firestore rules releases complete successfully.

- [ ] **Step 6: Verify production**

Confirm:

- `https://fantabeerpong.web.app` returns HTTP 200;
- callable functions are deployed in `europe-west1`;
- a production proposal can be created and resolved without direct client writes;
- the official result appears in calendar and bracket.

## Repository limitation

This workspace does not currently expose valid Git metadata. Do not initialize a repository or create commits unless explicitly requested. Replace the normal per-task commit checkpoints with a written list of changed files and fresh test evidence.
