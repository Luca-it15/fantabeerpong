# Team Request Owner Approval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let administrators and non-admin team owners resolve join requests without granting access to unrelated users.

**Architecture:** Keep the existing client-side Firestore transaction. Add a narrowly scoped rules helper that lets the actual team owner read the pending candidate profile, and constrain post-acceptance cleanup to requests owned by the caller.

**Tech Stack:** Firebase Firestore Security Rules, TypeScript, Vitest.

---

### Task 1: Add regression contracts

**Files:**
- Modify: `src/domain/teams/firestoreRules.test.ts`

- [x] **Step 1: Write failing tests**

Add textual rule assertions for a candidate-read helper that validates the
pending request and actual team owner. Add a source assertion that the cleanup
query filters by `ownerId`.

- [x] **Step 2: Verify the tests fail**

Run: `npm test -- src/domain/teams/firestoreRules.test.ts`

Expected: failures because the helper and cleanup filter do not exist.

### Task 2: Implement the authorization correction

**Files:**
- Modify: `firestore.rules`
- Modify: `src/services/teamService.ts`

- [x] **Step 1: Add the narrow rules helper**

Create `canTeamOwnerReadJoinCandidate(userId)` using the deterministic active
competition request document. Require pending status, matching requester,
matching request owner, matching team ID, and actual team ownership.

- [x] **Step 2: Use the helper for user reads**

Extend `match /users/{userId}` read permission to:

```text
isAdmin() || isSelf(userId) || canTeamOwnerReadJoinCandidate(userId)
```

- [x] **Step 3: Constrain cleanup**

Add this clause to the pending team request query:

```ts
where("ownerId", "==", uid)
```

- [x] **Step 4: Verify the focused tests pass**

Run: `npm test -- src/domain/teams/firestoreRules.test.ts`

Expected: all focused tests pass.

### Task 3: Verify the application

**Files:**
- No additional files.

- [x] **Step 1: Run all frontend tests**

Run: `npm test`

Expected: zero failures.

- [x] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite complete with exit code 0.
