# Tournament Tables and Live Matches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add configurable tournament tables, editable pre-start assignments, an explicit tournament start action, and conflict-safe automatic Live match progression.

**Architecture:** Put deterministic table assignment and Live selection in pure domain modules, with equivalent frontend and Cloud Functions types. Persist table assignments on matches and the authoritative active match map on the competition. All official-result transitions remain inside the existing Firestore transactions so table occupancy and result publication change atomically.

**Tech Stack:** React 19, TypeScript 5.8, Firebase Firestore, Firebase callable Cloud Functions, Vitest.

---

## File structure

- Create `src/domain/tournament/tables.ts`: frontend pure functions for assignment, reassignment, phase eligibility, Live selection, and display helpers.
- Create `src/domain/tournament/tables.test.ts`: domain-level table scheduling tests.
- Create `functions/src/tournamentTableEngine.ts`: server-safe equivalent operating on `ServerMatch` and `ServerTournamentSettings`.
- Create `functions/src/tournamentTableEngine.test.ts`: server scheduling and invariant tests.
- Modify `src/types/domain.ts`: persisted competition and match fields.
- Modify `src/domain/tournament/groups.ts`: defaults.
- Modify `src/utils/tournament.ts`: validation and generated match defaults.
- Modify `src/utils/tournamentValidation.test.ts`: table configuration validation.
- Modify `src/services/mappers/tournamentMappers.ts`: backward-compatible normalization.
- Modify `src/services/mappers/tournamentMappers.test.ts`: legacy data defaults.
- Modify `src/services/tournamentService.ts`: assignment persistence, start/reassign commands, generation/reset behavior.
- Modify `src/App.tsx`: admin handlers and derived Live state.
- Modify `src/components/app/AdminTabContent.tsx`: table count, assignment controls, and start button.
- Modify `src/components/app/TournamentTabContent.tsx`: table and Live rendering for group matches.
- Modify `src/components/KnockoutBracket.tsx`: table and Live rendering for knockout matches.
- Modify `src/components/ShotoutBoard.tsx`: table and Live rendering for shotouts.
- Modify `src/styles.css`: turquoise Live badge and admin assignment layout.
- Modify `functions/src/matchResultEngine.ts`: table-aware server types and atomic progression.
- Modify `functions/src/matchResultEngine.test.ts`: result-to-next-Live transitions.
- Modify `functions/src/matchResultFunctions.ts`: callable parsing, persistence, and start/reassignment functions.
- Modify `functions/src/matchResultFunctions.test.ts`: request and write-intent tests.
- Modify `functions/src/index.ts`: export new callable functions.
- Modify `src/services/matchResultService.ts`: callable clients.
- Modify `src/domain/matches/myMatches.ts`: restrict player result actions to Live matches.
- Modify `src/domain/matches/myMatches.test.ts`: player workflow gating.
- Modify `README.md`: document table lifecycle and Firestore fields.

## Task 1: Extend and normalize the persisted model

**Files:**
- Modify: `src/types/domain.ts`
- Modify: `src/domain/tournament/groups.ts`
- Modify: `src/services/mappers/tournamentMappers.ts`
- Test: `src/services/mappers/tournamentMappers.test.ts`
- Test: `src/utils/tournamentValidation.test.ts`

- [ ] **Step 1: Write failing mapper and default tests**

Add tests proving old documents normalize safely:

```ts
it("defaults legacy competitions to one stopped table", () => {
  const result = normalizeCompetitionData("competition-1", {
    name: "Legacy"
  });

  expect(result).toMatchObject({
    tableCount: 1,
    tournamentStartedAt: null,
    activeMatchIdsByTable: {}
  });
});
```

Add validation tests:

```ts
it("requires a positive integer table count", () => {
  expect(validateCompetitionConfiguration({
    ...buildSettings(),
    tableCount: 0
  })).toBe("Il numero di tavoli deve essere almeno 1.");

  expect(validateCompetitionConfiguration({
    ...buildSettings(),
    tableCount: 1.5
  })).toBe("Il numero di tavoli deve essere un numero intero.");
});
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```powershell
npx vitest run src/services/mappers/tournamentMappers.test.ts src/utils/tournamentValidation.test.ts
```

Expected: failures because the new fields and validation do not exist.

- [ ] **Step 3: Add domain fields and defaults**

Extend `TournamentSettings`:

```ts
tableCount: number;
tournamentStartedAt: string | null;
activeMatchIdsByTable: Record<string, string>;
```

Extend `Match`:

```ts
tableNumber: number | null;
tableOrder: number | null;
```

Add to `getDefaultSettings()`:

```ts
tableCount: 1,
tournamentStartedAt: null,
activeMatchIdsByTable: {},
```

Normalize competition data:

```ts
tableCount: Number.isInteger(raw.tableCount) && Number(raw.tableCount) > 0
  ? Number(raw.tableCount)
  : defaults.tableCount,
tournamentStartedAt: raw.tournamentStartedAt ?? null,
activeMatchIdsByTable: raw.activeMatchIdsByTable
  && typeof raw.activeMatchIdsByTable === "object"
  ? Object.fromEntries(
      Object.entries(raw.activeMatchIdsByTable)
        .filter(([table, matchId]) => /^\d+$/.test(table) && typeof matchId === "string")
    )
  : {},
```

Add to `validateCompetitionConfiguration()`:

```ts
if (!Number.isInteger(settings.tableCount)) {
  return "Il numero di tavoli deve essere un numero intero.";
}

if (settings.tableCount < 1) {
  return "Il numero di tavoli deve essere almeno 1.";
}
```

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run:

```powershell
npx vitest run src/services/mappers/tournamentMappers.test.ts src/utils/tournamentValidation.test.ts
```

Expected: all selected tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/types/domain.ts src/domain/tournament/groups.ts src/services/mappers/tournamentMappers.ts src/services/mappers/tournamentMappers.test.ts src/utils/tournamentValidation.test.ts
git commit -m "feat: add tournament table data model"
```

Repository note: the current `.git` directory is invalid. Restore valid Git metadata before executing commit steps; do not initialize a new repository over unknown history.

## Task 2: Build deterministic frontend table scheduling

**Files:**
- Create: `src/domain/tournament/tables.ts`
- Create: `src/domain/tournament/tables.test.ts`

- [ ] **Step 1: Write failing assignment tests**

Cover balanced assignment and stable ordering:

```ts
it("balances ordered matches across tables", () => {
  const assigned = assignMatchesToTables([
    scheduledMatch("m1", 1, 1),
    scheduledMatch("m2", 1, 2),
    scheduledMatch("m3", 1, 3),
    scheduledMatch("m4", 1, 4),
    scheduledMatch("m5", 2, 1)
  ], 2);

  expect(assigned.map(({ id, tableNumber, tableOrder }) => ({
    id,
    tableNumber,
    tableOrder
  }))).toEqual([
    { id: "m1", tableNumber: 1, tableOrder: 1 },
    { id: "m2", tableNumber: 2, tableOrder: 1 },
    { id: "m3", tableNumber: 1, tableOrder: 2 },
    { id: "m4", tableNumber: 2, tableOrder: 2 },
    { id: "m5", tableNumber: 1, tableOrder: 3 }
  ]);
});
```

Add tests for:

- preserving existing assignments while assigning only newly generated matches;
- moving a match before start and compacting both table queues;
- rejecting a table outside `1..tableCount`;
- ignoring completed, bye, placeholder, and hidden-phase matches;
- selecting one match per table;
- skipping a match whose team is already Live elsewhere;
- reconsidering all free tables after a result;
- returning no new Live matches in `setup` and `completed`.

- [ ] **Step 2: Run the new tests and verify RED**

Run:

```powershell
npx vitest run src/domain/tournament/tables.test.ts
```

Expected: module-not-found failure.

- [ ] **Step 3: Implement the pure scheduling API**

Export:

```ts
export function assignMatchesToTables(
  matches: Match[],
  tableCount: number,
  options?: { preserveAssigned?: boolean }
): Match[];

export function reassignMatchTable(
  matches: Match[],
  matchId: string,
  tableNumber: number,
  tableCount: number
): Match[];

export function isMatchInPlayablePhase(
  match: Match,
  settings: TournamentSettings
): boolean;

export function selectActiveMatchesByTable(
  matches: Match[],
  settings: TournamentSettings,
  current: Record<string, string>
): Record<string, string>;

export function isMatchLive(
  matchId: string,
  activeMatchIdsByTable: Record<string, string>
): boolean;
```

Use this ordering comparator:

```ts
const stageOrder = { group: 0, shotout: 1, knockout: 2 } as const;

function compareQueue(left: Match, right: Match) {
  return stageOrder[left.stage] - stageOrder[right.stage]
    || left.roundOrder - right.roundOrder
    || left.pairOrder - right.pairOrder
    || left.leg - right.leg
    || left.id.localeCompare(right.id);
}
```

When selecting Live matches:

```ts
const active = sanitizeCurrentActiveMatches(matches, settings, current);
const occupiedTeams = collectActiveTeamIds(matches, active);

for (let table = 1; table <= settings.tableCount; table += 1) {
  const key = String(table);
  if (active[key]) continue;

  const candidate = queueForTable(matches, table)
    .find((match) => (
      isMatchInPlayablePhase(match, settings)
      && match.status === "scheduled"
      && Boolean(match.homeTeamId)
      && (match.stage === "shotout" || Boolean(match.awayTeamId))
      && !occupiedTeams.has(match.homeTeamId as string)
      && (!match.awayTeamId || !occupiedTeams.has(match.awayTeamId))
    ));

  if (!candidate) continue;
  active[key] = candidate.id;
  occupiedTeams.add(candidate.homeTeamId as string);
  if (candidate.awayTeamId) occupiedTeams.add(candidate.awayTeamId);
}
```

- [ ] **Step 4: Run tests and verify GREEN**

Run:

```powershell
npx vitest run src/domain/tournament/tables.test.ts
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/domain/tournament/tables.ts src/domain/tournament/tables.test.ts
git commit -m "feat: add table scheduling domain rules"
```

## Task 3: Assign tables during generation, reset, and phase creation

**Files:**
- Modify: `src/utils/tournament.ts`
- Modify: `src/utils/tournament.test.ts`
- Modify: `src/services/tournamentService.ts`

- [ ] **Step 1: Write failing generation/reset tests**

Add assertions that generated matches initially contain:

```ts
expect(matches.every((match) => match.tableNumber === null)).toBe(true);
expect(matches.every((match) => match.tableOrder === null)).toBe(true);
```

Add pure scheduling tests in `src/domain/tournament/tables.test.ts` proving:

- generated schedules receive balanced assignments;
- regenerated schedules set `tournamentStartedAt: null`;
- regenerated schedules set `activeMatchIdsByTable: {}`;
- reset clears active matches and start time;
- newly synchronized shotouts preserve previous assignment and assign only new matches.

- [ ] **Step 2: Run focused tests and verify RED**

Run:

```powershell
npx vitest run src/utils/tournament.test.ts
```

Expected: failures on missing table fields or assignment behavior.

- [ ] **Step 3: Add match defaults and generation integration**

Every match constructor in `src/utils/tournament.ts` must include:

```ts
tableNumber: null,
tableOrder: null,
```

Before `writeMatches()`:

```ts
const scheduled = assignMatchesToTables(
  [...groupMatches, ...knockoutMatches],
  settings.tableCount
);
await writeMatches(settings.id, scheduled);
```

For direct knockout:

```ts
const knockout = assignMatchesToTables(
  resolveKnockoutAdvancement(generateKnockoutMatches(teams, settings.matchMode).matches),
  settings.tableCount
);
```

Every generation/reset competition patch must include:

```ts
tournamentStartedAt: null,
activeMatchIdsByTable: {},
```

When shotouts or a hydrated knockout round appear after start:

```ts
nextState = assignMatchesToTables(nextState, currentSettings.tableCount, {
  preserveAssigned: true
});
```

- [ ] **Step 4: Persist match table fields**

Add to `toFirestoreMatchPayload()`:

```ts
tableNumber: match.tableNumber ?? null,
tableOrder: match.tableOrder ?? null,
```

Normalize subscribed legacy matches:

```ts
tableNumber: Number.isInteger(match.tableNumber) ? match.tableNumber : null,
tableOrder: Number.isInteger(match.tableOrder) ? match.tableOrder : null,
```

- [ ] **Step 5: Run frontend tests**

Run:

```powershell
npx vitest run src/utils/tournament.test.ts src/domain/tournament/tables.test.ts
```

Expected: all selected tests pass.

- [ ] **Step 6: Commit**

```powershell
git add src/utils/tournament.ts src/utils/tournament.test.ts src/services/tournamentService.ts
git commit -m "feat: assign tables to generated matches"
```

## Task 4: Add server-side table scheduling and result progression

**Files:**
- Create: `functions/src/tournamentTableEngine.ts`
- Create: `functions/src/tournamentTableEngine.test.ts`
- Modify: `functions/src/matchResultEngine.ts`
- Modify: `functions/src/matchResultEngine.test.ts`

- [ ] **Step 1: Write failing server scheduling tests**

Mirror the frontend domain cases using `ServerMatch` and `ServerTournamentSettings`. Add a critical progression test:

```ts
it("moves Live to the next compatible match after the result", () => {
  const output = applyOfficialResultState({
    settings: settings({
      tournamentStartedAt: now,
      tableCount: 2,
      activeMatchIdsByTable: { "1": "m1", "2": "m2" }
    }),
    matches: [
      match({ id: "m1", tableNumber: 1, tableOrder: 1, homeTeamId: "a", awayTeamId: "b" }),
      match({ id: "m2", tableNumber: 2, tableOrder: 1, homeTeamId: "c", awayTeamId: "d" }),
      match({ id: "m3", tableNumber: 1, tableOrder: 2, homeTeamId: "c", awayTeamId: "e" }),
      match({ id: "m4", tableNumber: 1, tableOrder: 3, homeTeamId: "f", awayTeamId: "g" })
    ],
    matchId: "m1",
    result: { homeScore: 6, awayScore: 2, winnerTeamId: "a" },
    source: "admin",
    actor: { userId: "admin" },
    completedAt: now,
    teams: []
  });

  expect(output.competitionPatch).toMatchObject({
    activeMatchIdsByTable: { "1": "m4", "2": "m2" }
  });
});
```

Also test:

- a new shotout is assigned and activated when groups end;
- only the visible knockout round can become Live;
- completing one table can unblock another table;
- current Live entries survive unrelated recalculation;
- a non-Live scheduled match cannot receive its first official result;
- an already completed match can still be corrected by admin/marker.

- [ ] **Step 2: Run server tests and verify RED**

Run:

```powershell
npm --prefix functions test -- --run src/tournamentTableEngine.test.ts src/matchResultEngine.test.ts
```

Expected: failures because server table fields and rules do not exist.

- [ ] **Step 3: Implement the server engine**

Extend `ServerMatch`:

```ts
tableNumber: number | null;
tableOrder: number | null;
```

Extend `ServerTournamentSettings`:

```ts
tableCount: number;
tournamentStartedAt: string | null;
activeMatchIdsByTable: Record<string, string>;
```

Create server exports equivalent to the frontend:

```ts
export function assignServerMatchesToTables(...): ServerMatch[];
export function selectServerActiveMatchesByTable(...): Record<string, string>;
export function isServerMatchLive(...): boolean;
```

Before applying a first result:

```ts
const isCorrection = target.status === "completed";
if (
  !isCorrection
  && (
    !input.settings.tournamentStartedAt
    || !isServerMatchLive(target.id, input.settings.activeMatchIdsByTable)
  )
) {
  throw new Error("match/not-live");
}
```

After all advancement, shotout synchronization, and table assignment:

```ts
const activeMatchIdsByTable = selectServerActiveMatchesByTable(
  nextMatches,
  {
    ...input.settings,
    ...competitionPatch
  },
  input.settings.activeMatchIdsByTable
);

competitionPatch = {
  ...(competitionPatch ?? {}),
  activeMatchIdsByTable
};
```

- [ ] **Step 4: Run server tests and verify GREEN**

Run:

```powershell
npm --prefix functions test -- --run src/tournamentTableEngine.test.ts src/matchResultEngine.test.ts
```

Expected: all selected tests pass.

- [ ] **Step 5: Commit**

```powershell
git add functions/src/tournamentTableEngine.ts functions/src/tournamentTableEngine.test.ts functions/src/matchResultEngine.ts functions/src/matchResultEngine.test.ts
git commit -m "feat: advance live matches atomically"
```

## Task 5: Add callable start and pre-start reassignment commands

**Files:**
- Modify: `functions/src/matchResultFunctions.ts`
- Modify: `functions/src/matchResultFunctions.test.ts`
- Modify: `functions/src/index.ts`
- Modify: `src/services/matchResultService.ts`

- [ ] **Step 1: Write failing parser and transaction-helper tests**

Add parsers:

```ts
expect(parseStartTournamentRequest({
  competitionId: "competition-1"
})).toEqual({ competitionId: "competition-1" });

expect(parseAssignMatchTableRequest({
  competitionId: "competition-1",
  matchId: "match-1",
  tableNumber: 2
})).toEqual({
  competitionId: "competition-1",
  matchId: "match-1",
  tableNumber: 2
});
```

Test rejection of blank ids, non-integers, and values below one.

- [ ] **Step 2: Run tests and verify RED**

Run:

```powershell
npm --prefix functions test -- --run src/matchResultFunctions.test.ts
```

Expected: missing exports.

- [ ] **Step 3: Implement `startTournament` callable**

Inside one Firestore transaction:

1. require fresh admin role;
2. read competition and all matches;
3. reject if no matches, already started, or invalid table count;
4. assign any missing table metadata;
5. calculate the initial active map;
6. write changed matches;
7. patch competition:

```ts
{
  tournamentStartedAt: completedAt,
  activeMatchIdsByTable,
  updatedAt: FieldValue.serverTimestamp()
}
```

- [ ] **Step 4: Implement `assignMatchTable` callable**

Inside one transaction:

1. require fresh admin role;
2. reject when `tournamentStartedAt` is set;
3. validate `tableNumber <= competition.tableCount`;
4. call the pure server reassignment helper;
5. persist only matches whose `tableNumber` or `tableOrder` changed.

- [ ] **Step 5: Export and add frontend clients**

In `functions/src/index.ts` export:

```ts
export {
  assignMatchTable,
  startTournament
} from "./matchResultFunctions.js";
```

In `src/services/matchResultService.ts`:

```ts
export function startTournament(competitionId: string) {
  return callAppFunction<
    { competitionId: string },
    { ok: true; activeMatchIdsByTable: Record<string, string> }
  >("startTournament", { competitionId });
}

export function assignMatchTable(input: {
  competitionId: string;
  matchId: string;
  tableNumber: number;
}) {
  return callAppFunction<typeof input, { ok: true }>("assignMatchTable", input);
}
```

- [ ] **Step 6: Run tests and builds**

Run:

```powershell
npm --prefix functions test -- --run src/matchResultFunctions.test.ts src/tournamentTableEngine.test.ts src/matchResultEngine.test.ts
npm --prefix functions run build
```

Expected: tests and TypeScript build pass.

- [ ] **Step 7: Commit**

```powershell
git add functions/src/matchResultFunctions.ts functions/src/matchResultFunctions.test.ts functions/src/index.ts src/services/matchResultService.ts
git commit -m "feat: add tournament start and table assignment commands"
```

## Task 6: Gate player proposals and all score controls to Live matches

**Files:**
- Modify: `functions/src/matchResultFunctions.ts`
- Modify: `functions/src/matchResultFunctions.test.ts`
- Modify: `src/domain/matches/myMatches.ts`
- Modify: `src/domain/matches/myMatches.test.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: Write failing player workflow tests**

Add `isLive` to the My Matches row input and prove:

```ts
it("allows proposing only for the current Live match", () => {
  expect(buildMyMatchRows({
    ...baseInput,
    activeMatchIdsByTable: { "1": "match-1" }
  })[0].canPropose).toBe(true);

  expect(buildMyMatchRows({
    ...baseInput,
    activeMatchIdsByTable: {}
  })[0].canPropose).toBe(false);
});
```

Add server proposal tests that reject `match/not-live`.

- [ ] **Step 2: Run tests and verify RED**

Run:

```powershell
npx vitest run src/domain/matches/myMatches.test.ts
npm --prefix functions test -- --run src/matchResultFunctions.test.ts
```

Expected: Live gating assertions fail.

- [ ] **Step 3: Enforce Live on proposal creation**

When `proposeMatchResult` reads the competition, require:

```ts
const activeMatchIdsByTable = normalizedActiveMap(competition.activeMatchIdsByTable);
if (!Object.values(activeMatchIdsByTable).includes(input.matchId)) {
  throw appError(
    "match/not-live",
    "Puoi inserire il risultato solo mentre la partita è Live.",
    "failed-precondition"
  );
}
```

Approval remains valid for a proposal created while Live. The approval transaction publishes the result and atomically advances the table.

- [ ] **Step 4: Derive frontend Live ids once**

In `App.tsx`:

```ts
const liveMatchIds = useMemo(
  () => new Set(Object.values(competition?.activeMatchIdsByTable ?? {})),
  [competition?.activeMatchIdsByTable]
);
```

Use `liveMatchIds.has(match.id)` for:

- admin/marker result editors;
- My Matches proposal eligibility;
- shotout timer button;
- calendar badges.

Completed matches remain correctable through the existing privileged correction flow.

- [ ] **Step 5: Run focused tests**

Run:

```powershell
npx vitest run src/domain/matches/myMatches.test.ts
npm --prefix functions test -- --run src/matchResultFunctions.test.ts src/matchResultEngine.test.ts
```

Expected: all selected tests pass.

- [ ] **Step 6: Commit**

```powershell
git add functions/src/matchResultFunctions.ts functions/src/matchResultFunctions.test.ts src/domain/matches/myMatches.ts src/domain/matches/myMatches.test.ts src/App.tsx
git commit -m "feat: restrict results to live matches"
```

## Task 7: Build the admin table workflow

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/app/AdminTabContent.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Add component tests or extract testable view helpers**

The existing project does not use a React DOM test library. Extract pure labels/availability helpers into `src/domain/tournament/tables.ts` and test:

```ts
expect(getTournamentStartState({
  hasSchedule: true,
  tournamentStartedAt: null
})).toEqual({
  canStart: true,
  label: "Avvia torneo"
});
```

Also test that table assignment is editable only when a schedule exists and `tournamentStartedAt === null`.

- [ ] **Step 2: Run helper tests and verify RED**

Run:

```powershell
npx vitest run src/domain/tournament/tables.test.ts
```

Expected: missing helper failures.

- [ ] **Step 3: Add the table count field**

In the Format step:

```tsx
<div className="form-group">
  <label>Numero tavoli</label>
  <input
    type="number"
    min="1"
    step="1"
    value={competitionForm.tableCount}
    onChange={(event) => setCompetitionForm((current) => ({
      ...current,
      tableCount: Number(event.target.value)
    }))}
  />
</div>
```

In the summary step show:

```tsx
<p><strong>Tavoli:</strong> {competitionForm.tableCount}</p>
```

- [ ] **Step 4: Add start and reassignment handlers**

In `App.tsx`:

```ts
async function handleStartTournament() {
  if (!competition) return;
  await runAction("start-tournament", async () => {
    await startTournament(competition.id);
    setFeedback("Torneo avviato. Le prime partite compatibili sono Live.");
  });
}

async function handleAssignMatchTable(matchId: string, tableNumber: number) {
  if (!competition) return;
  await runAction(`assign-table-${matchId}`, async () => {
    await assignMatchTable({
      competitionId: competition.id,
      matchId,
      tableNumber
    });
    setFeedback(`Partita assegnata al tavolo ${tableNumber}.`);
  });
}
```

- [ ] **Step 5: Add admin controls**

In the Andamento section:

- show `Avvia torneo` after schedule generation and before start;
- show a turquoise `Torneo avviato` capsule after start;
- render ordered matches with stage, teams, current table, and a `<select>`;
- disable a row while `busyAction === assign-table-${match.id}`;
- hide or disable all selectors after start.

Use options:

```tsx
{Array.from({ length: competition.tableCount }, (_, index) => index + 1)
  .map((table) => (
    <option key={table} value={table}>Tavolo {table}</option>
  ))}
```

- [ ] **Step 6: Update regeneration copy**

Change the confirmation to state:

```text
Rigenerando il calendario verranno sostituiti gironi, tabellone, assegnazioni tavolo ed eventuali risultati. Il torneo tornerà allo stato non avviato. Vuoi continuare?
```

- [ ] **Step 7: Run tests and build**

Run:

```powershell
npx vitest run src/domain/tournament/tables.test.ts src/utils/tournamentValidation.test.ts
npm run build
```

Expected: tests and frontend build pass.

- [ ] **Step 8: Commit**

```powershell
git add src/App.tsx src/components/app/AdminTabContent.tsx src/styles.css src/domain/tournament/tables.ts src/domain/tournament/tables.test.ts
git commit -m "feat: add admin table controls"
```

## Task 8: Render table and turquoise Live state everywhere

**Files:**
- Modify: `src/components/app/TournamentTabContent.tsx`
- Modify: `src/components/KnockoutBracket.tsx`
- Modify: `src/components/ShotoutBoard.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Extend component contracts**

Pass:

```ts
liveMatchIds: ReadonlySet<string>;
```

to `TournamentTabContent`, `KnockoutBracket`, and `ShotoutBoard`.

- [ ] **Step 2: Render consistent match metadata**

For every individual match:

```tsx
<div className="match-table-meta">
  <span>{match.tableNumber ? `Tavolo ${match.tableNumber}` : "Tavolo da assegnare"}</span>
  {liveMatchIds.has(match.id) && (
    <span className="live-badge">Live</span>
  )}
</div>
```

For double-leg knockout series, render the metadata on each leg row because legs may occupy different tables.

- [ ] **Step 3: Add turquoise styles**

```css
.live-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 3px 9px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.match-table-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--text-muted);
}
```

- [ ] **Step 4: Gate controls visually**

Only render score/timer controls for:

```ts
liveMatchIds.has(match.id) || match.status === "completed"
```

The completed branch is reserved for privileged corrections; player proposal controls remain Live-only.

- [ ] **Step 5: Run build**

Run:

```powershell
npm run build
```

Expected: TypeScript and Vite build pass.

- [ ] **Step 6: Commit**

```powershell
git add src/components/app/TournamentTabContent.tsx src/components/KnockoutBracket.tsx src/components/ShotoutBoard.tsx src/styles.css
git commit -m "feat: show table and live match status"
```

## Task 9: Align legacy service paths and document the feature

**Files:**
- Modify: `src/services/tournamentService.ts`
- Modify: `README.md`

- [ ] **Step 1: Remove or guard the legacy non-transactional result path**

Search callers:

```powershell
rg -n "saveMatchResult\\(" src
```

The function currently has no callers. Delete the exported `saveMatchResult` function from `src/services/tournamentService.ts`; all official results must continue through `saveOfficialMatchResult`.

Do not leave a Firestore client-side result writer that can bypass Live progression.

- [ ] **Step 2: Document data and lifecycle**

Add to README:

```md
- Ogni competizione configura `tableCount`.
- Ogni match memorizza `tableNumber` e `tableOrder`.
- `tournamentStartedAt` separa calendario preparato e torneo avviato.
- `activeMatchIdsByTable` contiene al massimo una partita Live per tavolo.
- Il risultato ufficiale libera il tavolo e attiva atomicamente la prossima partita compatibile.
```

- [ ] **Step 3: Run static checks**

Run:

```powershell
rg -n "saveMatchResult\\(" src
npm run build
npm --prefix functions run build
```

Expected: no client-side direct result writer remains; both builds pass.

- [ ] **Step 4: Commit**

```powershell
git add src/services/tournamentService.ts README.md
git commit -m "docs: document tournament table lifecycle"
```

## Task 10: Full verification

**Files:**
- Verify all modified files.

- [ ] **Step 1: Run the complete frontend test suite**

```powershell
npm test
```

Expected: all frontend Vitest tests pass.

- [ ] **Step 2: Run the complete functions test suite**

```powershell
npm --prefix functions test
```

Expected: all Cloud Functions Vitest tests pass.

- [ ] **Step 3: Run both production builds**

```powershell
npm run build
npm --prefix functions run build
```

Expected: both builds exit with code `0`.

- [ ] **Step 4: Verify invariants by targeted search**

```powershell
rg -n "tableCount|tournamentStartedAt|activeMatchIdsByTable|tableNumber|tableOrder" src functions/src
rg -n "Live|live-badge|Tavolo" src/components src/styles.css
```

Confirm:

- every generated match has table fields;
- every result transaction updates the competition active map;
- no UI path enables a first result for a non-Live match;
- no client-side direct Firestore result writer remains.

- [ ] **Step 5: Manual browser verification**

Run:

```powershell
npm run dev
```

Verify:

1. create/edit a competition with two tables;
2. generate the calendar and confirm no Live labels;
3. move a pre-start match between tables;
4. start the tournament and confirm at most one Live per table;
5. confirm no team appears in two Live matches;
6. save one result and confirm the correct next compatible match becomes Live;
7. complete groups and confirm generated shotouts/finals receive tables and start without a second start command;
8. confirm mobile and desktop layouts show `Tavolo N` and turquoise `Live`.

- [ ] **Step 6: Final commit**

```powershell
git status --short
git add README.md src functions
git commit -m "feat: manage live tournament tables"
```
