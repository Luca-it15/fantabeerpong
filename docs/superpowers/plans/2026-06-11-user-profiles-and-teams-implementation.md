# User Profiles and Teams Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add secure user profiles, player/viewer onboarding, legacy linking, two-player team management, individual match statistics, settings, and Help while decomposing the largest modules.

**Architecture:** React feature modules read Firestore and call Firebase callable Functions for sensitive mutations. Pure TypeScript domain modules own validation and normalization; Functions reuse equivalent server-side rules and transactions. Existing tournament behavior is preserved behind smaller repositories and feature hooks.

**Tech Stack:** React 19, TypeScript 5.8, Vite 7, Firebase Auth/Firestore/Storage/Functions, Vitest, Firebase Functions v2.

---

### Task 1: Test infrastructure and shared domain contracts

**Files:**
- Modify: `package.json`
- Modify: `firebase.json`
- Create: `src/types/auth.ts`
- Create: `src/types/teams.ts`
- Create: `src/types/matchStats.ts`
- Create: `src/domain/profiles/profileRules.test.ts`
- Create: `src/domain/profiles/profileRules.ts`
- Create: `src/domain/matches/matchStatsRules.test.ts`
- Create: `src/domain/matches/matchStatsRules.ts`

- [ ] Add Vitest scripts and dependencies.
- [ ] Write failing tests for participation changes and 6/10 match-stat totals.
- [ ] Run targeted tests and verify RED.
- [ ] Implement minimal pure domain rules.
- [ ] Run targeted tests and verify GREEN.

### Task 2: Firebase client infrastructure and authentication onboarding

**Files:**
- Modify: `src/lib/firebase.ts`
- Refactor: `src/lib/auth.tsx`
- Create: `src/features/auth/authErrors.ts`
- Create: `src/features/auth/AuthPanel.tsx`
- Create: `src/features/auth/OnboardingPage.tsx`
- Create: `src/services/profileService.ts`
- Test: `src/features/auth/authErrors.test.ts`

- [ ] Write failing tests for stable Italian Auth error mapping.
- [ ] Add Storage and Functions clients.
- [ ] Split Auth UI from context.
- [ ] Persist provider metadata and incomplete onboarding safely.
- [ ] Add first-login player/viewer onboarding.
- [ ] Verify tests and build.

### Task 3: Profile, settings, image upload, and public projections

**Files:**
- Create: `src/features/profile/ProfilePage.tsx`
- Create: `src/features/profile/SettingsPage.tsx`
- Create: `src/features/profile/useProfileHistory.ts`
- Create: `src/services/imageService.ts`
- Create: `src/services/userCallableService.ts`
- Create: `src/components/common/ConfirmDialog.tsx`
- Test: `src/services/imageService.test.ts`

- [ ] Test image validation and profile capability derivation.
- [ ] Implement compressed Storage uploads.
- [ ] Add profile statistics and membership history.
- [ ] Add username, photo, password and participation settings.
- [ ] Block player-to-viewer transition while active in a team.

### Task 4: Team domain and frontend workflows

**Files:**
- Create: `src/domain/teams/teamRules.test.ts`
- Create: `src/domain/teams/teamRules.ts`
- Create: `src/services/teamService.ts`
- Create: `src/features/teams/TeamPage.tsx`
- Create: `src/features/teams/CreateTeamForm.tsx`
- Create: `src/features/teams/TeamSearch.tsx`
- Create: `src/features/teams/JoinRequestsPanel.tsx`

- [ ] Write failing tests for team state transitions and ownership transfer.
- [ ] Implement pure state rules.
- [ ] Implement Firestore subscriptions and callable commands.
- [ ] Build create/search/request/accept/reject/leave/delete UI.
- [ ] Verify team tests and build.

### Task 5: Cloud Functions foundation and user/team commands

**Files:**
- Create: `functions/package.json`
- Create: `functions/tsconfig.json`
- Create: `functions/src/index.ts`
- Create: `functions/src/auth.ts`
- Create: `functions/src/errors.ts`
- Create: `functions/src/profileFunctions.ts`
- Create: `functions/src/teamFunctions.ts`
- Create: `functions/src/teamTransactions.test.ts`

- [ ] Add Functions dependencies and test runner.
- [ ] Write failing tests for transaction preconditions.
- [ ] Implement onboarding and participation callable Functions.
- [ ] Implement create, request, resolve, leave and archive Functions.
- [ ] Verify Functions tests and TypeScript build.

### Task 6: Legacy player linking

**Files:**
- Create: `functions/src/legacyLinkFunctions.ts`
- Create: `src/services/legacyLinkService.ts`
- Create: `src/features/profile/LegacyPlayerLinkPanel.tsx`
- Create: `src/features/admin/LegacyLinkRequestsAdminPage.tsx`
- Test: `functions/src/legacyLinkFunctions.test.ts`

- [ ] Test single-approved-link and correction invariants.
- [ ] Implement request/review/correction Functions.
- [ ] Add player request and admin review UI.
- [ ] Preserve existing `players` documents and historical references.

### Task 7: Match results with individual statistics

**Files:**
- Create: `functions/src/matchStatsFunctions.ts`
- Create: `functions/src/matchStatsTransactions.test.ts`
- Create: `src/features/matches/MatchStatsEditor.tsx`
- Modify: `src/components/KnockoutBracket.tsx`
- Modify: `src/components/ShotoutBoard.tsx`
- Modify: `src/components/app/TournamentTabContent.tsx`

- [ ] Test hit-total equality, defense limits, participant validation and correction idempotency.
- [ ] Implement versioned stat events and aggregate rebuild.
- [ ] Add per-player result inputs with visible residual totals.
- [ ] Route marker/admin result saves through callable Function.
- [ ] Verify result tests and existing tournament behavior.

### Task 8: Security rules, indexes, and Storage rules

**Files:**
- Modify: `firestore.rules`
- Modify: `firestore.indexes.json`
- Create: `storage.rules`
- Modify: `firebase.json`
- Create: `tests/rules/firestore.rules.test.ts`
- Create: `tests/rules/storage.rules.test.ts`

- [ ] Test denied direct writes to roles, stats, memberships and team state.
- [ ] Test public projections and private email behavior.
- [ ] Test owner-only image paths and file constraints.
- [ ] Implement Firestore indexes and Storage rules.
- [ ] Run emulator rules tests.

### Task 9: Help and application navigation

**Files:**
- Create: `src/features/help/HelpPage.tsx`
- Create: `src/app/navigation.ts`
- Create: `src/app/AppShell.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

- [ ] Add typed navigation with role/type visibility.
- [ ] Add Profile, My Team, Settings and Help destinations.
- [ ] Write the approved short guide covering all user and admin flows.
- [ ] Preserve the existing palette and responsive shell.
- [ ] Verify keyboard focus and responsive layout in browser.

### Task 10: Refactor oversized tournament and admin modules

**Files:**
- Split: `src/services/tournamentService.ts`
- Split: `src/utils/tournament.ts`
- Split: `src/components/app/AdminTabContent.tsx`
- Create: `src/features/tournament/hooks/useCompetitionData.ts`
- Create: `src/features/tournament/hooks/useTournamentAdmin.ts`
- Test: `src/domain/tournament/*.test.ts`

- [ ] Add characterization tests for schedule, standings, shotout and knockout behavior.
- [ ] Extract repositories and tournament domain modules without behavior changes.
- [ ] Split admin pages by responsibility.
- [ ] Reduce `App.tsx` to shell and feature composition.
- [ ] Run all tests and production build.

### Task 11: Documentation, migration, and final verification

**Files:**
- Modify: `README.md`
- Create: `docs/migration/user-profiles-and-teams.md`
- Create: `functions/src/migrations/backfillProfiles.ts`
- Create: `functions/src/migrations/backfillTeams.ts`

- [ ] Document Firebase Auth, Storage, Functions and emulator setup.
- [ ] Add idempotent migrations for profiles and legacy teams.
- [ ] Run frontend tests, Functions tests, rules tests and builds.
- [ ] Verify login, onboarding, team lifecycle, settings, Help and result entry manually.
- [ ] Audit every acceptance criterion from the approved specification.
