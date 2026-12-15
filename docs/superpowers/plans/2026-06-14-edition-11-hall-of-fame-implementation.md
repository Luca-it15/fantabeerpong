# 11th Edition and Hall of Fame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Archive the completed 10th edition in an immutable Hall of Fame snapshot, create a clean 11th edition from its configuration, and expose completed-edition podiums on a dedicated page using the existing site design.

**Architecture:** Pure domain helpers derive podium snapshots and the next-edition draft from already loaded tournament data. A Firestore service validates idempotency and commits the old-edition metadata, immutable snapshot, new competition, and active competition pointer in one batch. React subscribes to public Hall of Fame documents, renders a dedicated page, and exposes the rollover only to admins.

**Tech Stack:** React 19, TypeScript, Firebase Firestore, Vitest, existing CSS design tokens.

---

### Task 1: Hall of Fame Domain Model

**Files:**
- Modify: `src/types/domain.ts`
- Create: `src/domain/hallOfFame/hallOfFame.ts`
- Create: `src/domain/hallOfFame/hallOfFame.test.ts`

- [ ] **Step 1: Write failing tests for Beer Pong podium extraction**

Create fixtures containing completed semifinal and final series. Assert that the helper returns the champion, runner-up, and both semifinal losers with placement `3`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd test -- src/domain/hallOfFame/hallOfFame.test.ts`

Expected: FAIL because `buildBeerPongPodium` does not exist.

- [ ] **Step 3: Implement typed podium snapshots and series resolution**

Add `HallOfFameSnapshot`, Beer Pong podium, fantasy podium, team snapshot, and player snapshot types. Implement deterministic knockout-series resolution matching the existing win-count, aggregate-score, second-leg-winner rules.

- [ ] **Step 4: Write and verify failing tests for fantasy podium and next edition**

Assert that the first three fantasy ranking rows are snapshotted with points, captain, and picks. Assert that fewer than three rows throws. Assert that the next-edition draft copies tournament/scoring configuration but resets identity, dates, teams, draw, stage, and generated-final-state fields.

- [ ] **Step 5: Implement the minimal helpers**

Implement:

```ts
buildHallOfFameSnapshot(input)
buildNextEditionDraft(source, 11)
```

with explicit errors for incomplete competition, missing final/semifinals, missing teams, and incomplete fantasy podium.

- [ ] **Step 6: Run focused tests and verify GREEN**

Run: `npm.cmd test -- src/domain/hallOfFame/hallOfFame.test.ts`

Expected: all Hall of Fame domain tests pass.

### Task 2: Firestore Mapping and Atomic Rollover

**Files:**
- Modify: `src/services/mappers/tournamentMappers.ts`
- Modify: `src/services/mappers/tournamentMappers.test.ts`
- Modify: `src/services/tournamentService.ts`
- Modify: `firestore.rules`

- [ ] **Step 1: Write a failing mapper test**

Test normalization of a Hall of Fame document, including edition number, nested player snapshots, tied third places, and fantasy points.

- [ ] **Step 2: Run mapper tests and verify RED**

Run: `npm.cmd test -- src/services/mappers/tournamentMappers.test.ts`

Expected: FAIL because `normalizeHallOfFameSnapshot` does not exist.

- [ ] **Step 3: Implement normalization and subscription**

Add:

```ts
normalizeHallOfFameSnapshot(snapshotId, raw)
subscribeHallOfFame(onValue)
```

Query snapshots by `editionNumber desc`.

- [ ] **Step 4: Implement the atomic rollover service**

Add `rolloverCompletedEdition` accepting the already loaded competition, teams, matches, rosters, and final fantasy ranking. It must:

1. derive the snapshot and next draft before writing;
2. read `hallOfFame/{sourceCompetitionId}`;
3. query for a competition whose `sourceCompetitionId` matches the source;
4. reject duplicate snapshot or duplicate rollover;
5. batch-create the snapshot;
6. merge edition metadata into the old competition;
7. create the 11th-edition competition with `sourceCompetitionId`;
8. update `settings/main.activeCompetitionId`;
9. commit once and return the new competition ID.

- [ ] **Step 5: Lock Hall of Fame rules**

Allow public reads, admin-only creates, and deny update/delete:

```firestore
match /hallOfFame/{snapshotId} {
  allow read: if true;
  allow create: if isAdmin();
  allow update, delete: if false;
}
```

- [ ] **Step 6: Run mapper and full unit tests**

Run: `npm.cmd test`

Expected: all tests pass.

### Task 3: Dedicated Hall of Fame Page

**Files:**
- Create: `src/features/hallOfFame/HallOfFamePage.tsx`
- Modify: `src/components/app/AppSidebar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles/features.css`

- [ ] **Step 1: Add the navigation contract**

Extend `AppTab` with `hall-of-fame` and add a permanent sidebar button immediately after tournament rankings.

- [ ] **Step 2: Build the dedicated page**

Render one existing-style section card per completed edition, ordered newest first. Each card contains:

- Beer Pong podium: first, second, and both tied thirds;
- team name, image, and player snapshots;
- Fantasy podium: first, second, third, final points, and captain;
- an empty state when no snapshots exist.

- [ ] **Step 3: Subscribe and route in App**

Add Hall of Fame state, subscribe once, and render `HallOfFamePage` when the new tab is active. Do not include the current competition unless a snapshot exists.

- [ ] **Step 4: Add styles using existing design tokens**

Use `var(--accent)`, `var(--accent-soft)`, `var(--text-primary)`, `var(--text-muted)`, `var(--border-light)`, existing shadows, radii, and responsive breakpoints. Add no independent color system.

- [ ] **Step 5: Build**

Run: `npm.cmd run build`

Expected: TypeScript and Vite build succeed.

### Task 4: Admin Rollover Flow

**Files:**
- Modify: `src/components/app/AdminTabContent.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Add the completed-edition action contract**

Pass `canRolloverEdition` and `handleRolloverEdition` to `AdminTabContent`. Show the action only for the active completed competition.

- [ ] **Step 2: Add explicit confirmation**

The confirmation states that the 10th edition remains archived, an immutable snapshot is created, and a clean 11th edition becomes active.

- [ ] **Step 3: Wire the service**

Call `rolloverCompletedEdition` inside `runAction("rollover-edition", ...)`, using current teams, matches, rosters, and `fantasyRanking`. Report the returned edition as active and switch navigation to Hall of Fame after success.

- [ ] **Step 4: Verify tests and build**

Run:

```powershell
npm.cmd test
npm.cmd run build
```

Expected: all tests and build pass.

### Task 5: Deploy and Execute the Real Edition Transition

**Files:**
- Generated: `dist/**`
- Deploy targets: Firebase Hosting and Firestore rules/indexes

- [ ] **Step 1: Inspect the production 10th-edition data**

Use the public Firestore reads or the deployed app to confirm the active competition is completed and has enough Beer Pong and fantasy data for both full podiums.

- [ ] **Step 2: Deploy Hosting and Firestore**

Run:

```powershell
firebase deploy --project fantabeerpong --only hosting,firestore
```

Expected: deploy completes and reports `https://fantabeerpong.web.app`.

- [ ] **Step 3: Execute the rollover once as an admin**

Use the production admin UI action. Confirm the exact transition immediately before the write if the browser session requires login.

- [ ] **Step 4: Verify production state**

Confirm:

- `settings/main.activeCompetitionId` points to the new 11th edition;
- the old competition and both subcollections remain;
- `hallOfFame/{10thCompetitionId}` exists;
- Hall of Fame shows both complete podiums;
- the 11th edition has no dates, team IDs, matches, or fantasy rosters.

- [ ] **Step 5: Final verification**

Run fresh local tests/build and fetch the public site with HTTP status 200. Report any deployment limitation explicitly.
