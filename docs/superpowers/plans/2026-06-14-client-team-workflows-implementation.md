# Client Team Workflows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace unavailable team Cloud Functions with secure Firestore client transactions, enforce competition-scoped case-insensitive names, reset memberships on edition rollover, and redirect players to team setup.

**Architecture:** Pure helpers own normalization, reservation keys, and transition decisions. `teamService.ts` performs authenticated Firestore transactions against teams, requests, memberships, users, and competition-scoped name reservations. Firestore rules validate client writes, while App-level callbacks handle one-time navigation.

**Tech Stack:** React 19, TypeScript, Firebase Auth/Firestore, Vitest.

---

### Task 1: Team Naming and Navigation Domain

**Files:**
- Modify: `src/domain/teams/teamRules.ts`
- Modify: `src/domain/teams/teamRules.test.ts`
- Modify: `src/domain/profiles/profileRules.ts`
- Modify: `src/domain/profiles/profileRules.test.ts`

- [ ] Write failing tests for normalized names, safe deterministic reservation keys, distinct competition namespaces, and redirect decisions.
- [ ] Run focused tests and confirm missing-helper failures.
- [ ] Implement `normalizeTeamName`, `buildTeamNameReservationKey`, and `getPostParticipationNavigation`.
- [ ] Run focused tests and confirm all pass.

### Task 2: Client Firestore Team Commands

**Files:**
- Modify: `src/types/teams.ts`
- Rewrite: `src/services/teamService.ts`
- Modify: `src/services/callableService.ts`

- [ ] Extend team and request types with `competitionId`.
- [ ] Scope recruiting/complete subscriptions and pending requests to the active competition.
- [ ] Replace `create` with a Firestore transaction that verifies the current profile, pending requests, and reservation, then creates team, reservation, membership, and active-team pointer atomically.
- [ ] Replace request, cancel, resolve, leave, and delete/archive commands with Firestore transactions/batches preserving current behavior.
- [ ] Map known local service errors to the existing Italian UI messages.
- [ ] Run TypeScript build to expose contract mismatches.

### Task 3: Firestore Security Rules

**Files:**
- Modify: `firestore.rules`

- [ ] Add helpers for active competition, valid participation type, self-owned team creation, and two-member limits.
- [ ] Permit player-team writes only when the authenticated user is the relevant owner/requester/member.
- [ ] Add rules for `competitions/{competitionId}/teamNames/{safeNameKey}` matching the corresponding team.
- [ ] Permit request and membership writes only with matching authenticated identities and immutable ownership fields.
- [ ] Compile rules through Firebase deploy dry path/build verification.

### Task 4: Team UI and Redirects

**Files:**
- Modify: `src/features/teams/TeamPage.tsx`
- Modify: `src/features/profile/SettingsPage.tsx`
- Modify: `src/lib/auth.tsx`
- Modify: `src/App.tsx`

- [ ] Pass active competition ID to TeamPage and team subscriptions/commands.
- [ ] After onboarding as player, emit a one-time navigation intent consumed by App to open `team`.
- [ ] After changing viewer to player, invoke an App navigation callback to open `team`.
- [ ] Preserve viewer navigation to tournament overview.
- [ ] Verify create/search UI reports duplicate names and no longer calls Functions.

### Task 5: Edition Rollover Cleanup

**Files:**
- Modify: `src/services/tournamentService.ts`
- Modify: `src/domain/hallOfFame/hallOfFame.test.ts`

- [ ] Add a failing test for rollover cleanup decisions.
- [ ] Build cleanup payloads for old-edition active teams, affected users, pending requests, and name reservations.
- [ ] Extend rollover to archive old teams, clear user active-team IDs, expire requests, and remove reservations in the same controlled operation.
- [ ] Verify the 11th edition starts with no active player teams.

### Task 6: Verification and Deployment

**Files:**
- Generated: `dist/**`

- [ ] Run full frontend tests.
- [ ] Run frontend build.
- [ ] Deploy Hosting and Firestore.
- [ ] Reproduce onboarding redirect and team creation in production.
- [ ] Verify duplicate name rejection ignores case and spacing.
- [ ] Verify same name can be reused after archive/delete and in another edition.
- [ ] Complete the 10th-to-11th rollover after the admin session is available.
