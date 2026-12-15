# Fantasy Team Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-page fantasy team editor with a three-step, explicitly saved wizard and move the fantasy ranking to its own sidebar destination.

**Architecture:** Keep Firestore types and services unchanged. Move draft comparison, captain normalization, step availability, and serialization into a small pure domain module; keep draft state and external-navigation protection in `App`; split the wizard and ranking into focused presentation components.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, existing CSS system, Firebase services already present in the application.

---

## File map

- Create `src/domain/fantasy/fantasyWizard.ts`: pure draft, dirty-state, step-access, captain-reset, and serialization rules.
- Create `src/domain/fantasy/fantasyWizard.test.ts`: TDD coverage for the wizard rules.
- Replace `src/components/app/FantasyTabContent.tsx`: focused three-step wizard UI.
- Create `src/components/app/FantasyRankingPage.tsx`: standalone fantasy ranking UI.
- Modify `src/components/app/AppSidebar.tsx`: add the `fantasy-ranking` route and menu entry.
- Modify `src/App.tsx`: own explicit captain and wizard-step state, initialize from saved roster, protect external navigation, save normalized draft, and render the new ranking page.
- Modify `src/styles.css`: wizard, stepper, status, captain selection, summary, ranking, responsive, focus, and read-only styles.
- Modify `src/features/help/HelpPage.tsx`: update the fantasy-team help text to match the new flow.

### Task 1: Pure fantasy wizard rules

**Files:**
- Create: `src/domain/fantasy/fantasyWizard.ts`
- Test: `src/domain/fantasy/fantasyWizard.test.ts`

- [ ] **Step 1: Write failing tests for draft comparison and captain validity**

```ts
import { describe, expect, it } from "vitest";
import {
  buildFantasyDraft,
  fantasyDraftsEqual,
  reconcileFantasyCaptain
} from "./fantasyWizard";

describe("fantasy wizard draft rules", () => {
  it("ignores non-captain ordering when comparing drafts", () => {
    expect(fantasyDraftsEqual(
      buildFantasyDraft(["a", "b", "c"], "c"),
      buildFantasyDraft(["b", "a", "c"], "c")
    )).toBe(true);
  });

  it("treats a captain change as an unsaved change", () => {
    expect(fantasyDraftsEqual(
      buildFantasyDraft(["a", "b", "c"], "c"),
      buildFantasyDraft(["a", "b", "c"], "b")
    )).toBe(false);
  });

  it("clears the captain when that team is removed", () => {
    expect(reconcileFantasyCaptain(["a", "b"], "c")).toBeNull();
    expect(reconcileFantasyCaptain(["a", "b"], "b")).toBe("b");
  });
});
```

- [ ] **Step 2: Run the tests and verify RED**

Run:

```powershell
npm test -- src/domain/fantasy/fantasyWizard.test.ts
```

Expected: FAIL because `fantasyWizard.ts` does not exist.

- [ ] **Step 3: Implement draft construction, canonical comparison, and captain reconciliation**

```ts
import type { FantasyRoster } from "../../types/domain";

export type FantasyWizardStep = "teams" | "captain" | "confirm";

export type FantasyDraft = {
  teamIds: string[];
  captainTeamId: string | null;
};

export function buildFantasyDraft(teamIds: string[], captainTeamId: string | null): FantasyDraft {
  return {
    teamIds: [...new Set(teamIds)],
    captainTeamId: teamIds.includes(captainTeamId ?? "") ? captainTeamId : null
  };
}

export function reconcileFantasyCaptain(teamIds: string[], captainTeamId: string | null) {
  return captainTeamId && teamIds.includes(captainTeamId) ? captainTeamId : null;
}

export function fantasyDraftsEqual(left: FantasyDraft, right: FantasyDraft) {
  const leftIds = [...left.teamIds].sort();
  const rightIds = [...right.teamIds].sort();

  return left.captainTeamId === right.captainTeamId
    && leftIds.length === rightIds.length
    && leftIds.every((teamId, index) => teamId === rightIds[index]);
}
```

- [ ] **Step 4: Add failing tests for step access and persistence compatibility**

```ts
import {
  canOpenFantasyStep,
  serializeFantasyDraft
} from "./fantasyWizard";

it("unlocks steps only after their prerequisites are complete", () => {
  expect(canOpenFantasyStep("teams", 2, 5, null)).toBe(true);
  expect(canOpenFantasyStep("captain", 2, 5, null)).toBe(false);
  expect(canOpenFantasyStep("captain", 5, 5, null)).toBe(true);
  expect(canOpenFantasyStep("confirm", 5, 5, null)).toBe(false);
  expect(canOpenFantasyStep("confirm", 5, 5, "b")).toBe(true);
});

it("serializes the captain last for backward compatibility", () => {
  expect(serializeFantasyDraft(buildFantasyDraft(["c", "a", "b"], "a"))).toEqual({
    teamIds: ["c", "b", "a"],
    captainTeamId: "a"
  });
});
```

- [ ] **Step 5: Run the tests and verify RED**

Run the same targeted command.

Expected: FAIL because `canOpenFantasyStep` and `serializeFantasyDraft` are missing.

- [ ] **Step 6: Implement step access and serialization**

```ts
export function canOpenFantasyStep(
  step: FantasyWizardStep,
  selectedCount: number,
  requiredCount: number,
  captainTeamId: string | null
) {
  if (step === "teams") return true;
  if (selectedCount !== requiredCount) return false;
  return step === "captain" || Boolean(captainTeamId);
}

export function serializeFantasyDraft(draft: FantasyDraft) {
  const captainTeamId = reconcileFantasyCaptain(draft.teamIds, draft.captainTeamId);
  const teamIds = captainTeamId
    ? [...draft.teamIds.filter((teamId) => teamId !== captainTeamId), captainTeamId]
    : [...draft.teamIds];

  return { teamIds, captainTeamId };
}

export function draftFromRoster(roster: FantasyRoster | null | undefined) {
  return buildFantasyDraft(roster?.teamIds ?? [], roster?.captainTeamId ?? null);
}
```

- [ ] **Step 7: Run targeted tests and verify GREEN**

Run:

```powershell
npm test -- src/domain/fantasy/fantasyWizard.test.ts
```

Expected: all fantasy wizard tests PASS.

### Task 2: Replace the editor with a three-step wizard

**Files:**
- Modify: `src/components/app/FantasyTabContent.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Change the component contract**

Remove drag state and drag callbacks. Add:

```ts
import type { FantasyWizardStep } from "../../domain/fantasy/fantasyWizard";

type FantasyTabContentProps = {
  competition: TournamentSettings | null;
  competitionTeams: Team[];
  lockClosed: boolean;
  selectedTeamIds: string[];
  selectedFantasyTeams: Team[];
  captainTeamId: string | null;
  currentStep: FantasyWizardStep;
  hasUnsavedChanges: boolean;
  hasSavedRoster: boolean;
  busyAction: string | null;
  onStepChange: (step: FantasyWizardStep) => void;
  onToggleFantasyPick: (teamId: string) => void;
  onCaptainChange: (teamId: string) => void;
  onSaveFantasyTeam: () => void;
  onDeleteFantasyTeam?: () => void;
  teamRosterText: (team: Team) => string;
};
```

- [ ] **Step 2: Implement the accessible stepper**

Use a labelled ordered list. Buttons for locked steps are disabled; completed steps expose `aria-label` text such as `Torna alla fase Squadre`.

```tsx
const steps = [
  { id: "teams", label: "Squadre" },
  { id: "captain", label: "Capitano" },
  { id: "confirm", label: "Conferma" }
] as const;

<ol className="fantasy-stepper" aria-label="Creazione squadra Fanta">
  {steps.map((step, index) => {
    const available = canOpenFantasyStep(
      step.id,
      selectedTeamIds.length,
      competition.maxFantasyTeams,
      captainTeamId
    );
    const active = currentStep === step.id;
    return (
      <li className={active ? "active" : available ? "available" : "locked"} key={step.id}>
        <button
          aria-current={active ? "step" : undefined}
          disabled={!available}
          onClick={() => onStepChange(step.id)}
          type="button"
        >
          <span>{available && !active ? "✓" : index + 1}</span>
          {step.label}
        </button>
      </li>
    );
  })}
</ol>
```

- [ ] **Step 3: Implement Phase 1**

Render only team cards, `n/max selezionate`, and `Continua`. Use `aria-pressed={selected}` on each card. Disable `Continua` unless the exact configured count is selected.

- [ ] **Step 4: Implement Phase 2**

Render only selected teams as radio-style cards:

```tsx
<button
  aria-pressed={captainTeamId === team.id}
  className={`fantasy-captain-card ${captainTeamId === team.id ? "selected" : ""}`}
  disabled={lockClosed}
  onClick={() => onCaptainChange(team.id)}
  role="radio"
  type="button"
>
  <span aria-hidden="true">{captainTeamId === team.id ? "★" : "○"}</span>
  <span><strong>{team.name}</strong><small>{teamRosterText(team)}</small></span>
  {captainTeamId === team.id ? <span>Capitano</span> : null}
</button>
```

Wrap the list in `role="radiogroup"` and disable `Continua` until a captain exists.

- [ ] **Step 5: Implement Phase 3**

Render the selected team list, identify the captain with a star and explicit text, show market state, and place the single primary `Salva squadra` action here.

Show:

```tsx
<div className={`fantasy-save-status ${hasUnsavedChanges ? "unsaved" : "saved"}`} role="status">
  {hasUnsavedChanges
    ? "Modifiche non salvate. Salva per renderle definitive."
    : hasSavedRoster
      ? "Squadra salvata."
      : "Completa le fasi per salvare la squadra."}
</div>
```

- [ ] **Step 6: Add focused styles**

Add `.fantasy-wizard`, `.fantasy-stepper`, `.fantasy-phase`, `.fantasy-wizard-actions`, `.fantasy-save-status`, `.fantasy-captain-card`, `.fantasy-summary-list`, focus-visible states, disabled states, and a mobile stepper layout. Remove obsolete drag-only styles after confirming no other component uses them.

- [ ] **Step 7: Verify type-checking catches the old contract**

Run:

```powershell
npm run build
```

Expected: FAIL in `App.tsx` because it still passes drag and ranking props. This is the expected integration RED state.

### Task 3: Integrate draft state, explicit captain, and save behavior

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Replace drag state with wizard state**

Remove `CaptainDragState`, `CAPTAIN_DRAG_THRESHOLD`, and `captainDrag`. Add:

```ts
const [fantasyStep, setFantasyStep] = useState<FantasyWizardStep>("teams");
const [captainTeamId, setCaptainTeamId] = useState<string | null>(null);
```

Import the pure rules from `src/domain/fantasy/fantasyWizard.ts`.

- [ ] **Step 2: Initialize draft and saved baseline from the current roster**

Derive:

```ts
const savedFantasyRoster = user
  ? rosters.find((roster) => roster.ownerId === user.uid) ?? null
  : null;
const savedFantasyDraft = useMemo(
  () => draftFromRoster(savedFantasyRoster),
  [savedFantasyRoster]
);
const currentFantasyDraft = useMemo(
  () => buildFantasyDraft(selectedTeamIds, captainTeamId),
  [captainTeamId, selectedTeamIds]
);
const hasUnsavedFantasyChanges = !fantasyDraftsEqual(currentFantasyDraft, savedFantasyDraft);
```

In the existing roster synchronization effect, set both selected IDs and captain from the saved roster and reset the step to `teams`.

- [ ] **Step 3: Update selection and captain handlers**

When toggling a team, calculate the next IDs and call:

```ts
setCaptainTeamId((currentCaptain) => reconcileFantasyCaptain(nextTeamIds, currentCaptain));
```

Replace `moveFantasyPickToCaptain` and all pointer handlers with:

```ts
function selectFantasyCaptain(teamId: string) {
  if (selectedTeamIds.includes(teamId)) {
    setCaptainTeamId(teamId);
  }
}
```

- [ ] **Step 4: Normalize data at save time**

Before calling `saveFantasyRoster`, use:

```ts
const serializedDraft = serializeFantasyDraft(currentFantasyDraft);
```

Validate both exact team count and non-null captain. Persist `serializedDraft.teamIds` and `serializedDraft.captainTeamId`. Update feedback to:

```ts
"Squadra Fanta salvata."
```

- [ ] **Step 5: Reset the complete wizard after deletion**

After deletion, clear team IDs and captain, and set the phase to `teams`.

- [ ] **Step 6: Render the new wizard contract**

Pass `fantasyStep`, `hasUnsavedFantasyChanges`, `hasSavedRoster`, `setFantasyStep`, and `selectFantasyCaptain`. Remove ranking and drag props.

- [ ] **Step 7: Run targeted tests and build**

Run:

```powershell
npm test -- src/domain/fantasy/fantasyWizard.test.ts
npm run build
```

Expected: tests PASS and build PASS before navigation/ranking changes.

### Task 4: Protect unsaved changes during external navigation

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add browser unload protection**

```ts
useEffect(() => {
  if (!hasUnsavedFantasyChanges) return;

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = "";
  };

  window.addEventListener("beforeunload", handleBeforeUnload);
  return () => window.removeEventListener("beforeunload", handleBeforeUnload);
}, [hasUnsavedFantasyChanges]);
```

- [ ] **Step 2: Guard sidebar navigation**

At the start of `navigateTo`, if leaving `fantasy` with a dirty draft, call:

```ts
const confirmed = window.confirm("Hai modifiche non salvate. Vuoi uscire e perderle?");
if (!confirmed) return;
```

On confirmation, restore the saved draft and reset `fantasyStep` before navigating.

- [ ] **Step 3: Guard logout and other direct tab changes**

Create `discardFantasyDraft()` and use a guarded logout handler. Replace direct `setActiveTab(...)` calls that can execute while the user is on the fantasy page with `navigateTo(...)` where applicable.

- [ ] **Step 4: Build**

Run `npm run build`.

Expected: PASS.

### Task 5: Move ranking to a standalone section

**Files:**
- Create: `src/components/app/FantasyRankingPage.tsx`
- Modify: `src/components/app/AppSidebar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Add the route and menu item**

Add `"fantasy-ranking"` to `AppTab`. Place `Classifica Fanta` immediately after `Squadra Fanta` and before `Punteggi Fanta`.

- [ ] **Step 2: Create the ranking component**

Use this focused contract:

```ts
type FantasyRankingPageProps = {
  fantasyRanking: FantasyRankingRow[];
  userId?: string;
};
```

Render position, display name, picks, explicit captain, and points. Use the existing empty state text when no participants exist.

- [ ] **Step 3: Render the standalone page**

In `App.tsx`:

```tsx
{activeTab === "fantasy-ranking" && (
  <FantasyRankingPage fantasyRanking={fantasyRanking} userId={user?.uid} />
)}
```

- [ ] **Step 4: Add ranking-specific styles**

Add `.fantasy-ranking-list`, `.fantasy-ranking-row`, `.fantasy-ranking-position`, `.fantasy-ranking-picks`, `.fantasy-ranking-captain`, and `.fantasy-ranking-points`, including a compact mobile layout.

- [ ] **Step 5: Build**

Run `npm run build`.

Expected: PASS and no ranking markup remains inside `FantasyTabContent`.

### Task 6: Update help text and perform full verification

**Files:**
- Modify: `src/features/help/HelpPage.tsx`

- [ ] **Step 1: Update user guidance**

Replace the old instruction about moving the captain to the last position with:

```ts
["Squadra Fanta", "Segui le tre fasi: scegli le squadre, nomina il capitano e controlla il riepilogo. Le modifiche diventano definitive solo quando premi Salva squadra."],
["Modifiche non salvate", "Puoi tornare alle fasi già completate. Se cambi una scelta, salva di nuovo prima di uscire dalla pagina."],
["Classifica Fanta", "La classifica Fanta è disponibile in una voce separata del menu."],
```

- [ ] **Step 2: Run the complete test suite**

Run:

```powershell
npm test
```

Expected: all tests PASS.

- [ ] **Step 3: Run production build**

Run:

```powershell
npm run build
```

Expected: TypeScript and Vite build PASS without warnings caused by the change.

- [ ] **Step 4: Perform browser verification**

Verify desktop and mobile:

- only one wizard phase is visible at a time;
- locked phases cannot be opened;
- completed phases can be reopened;
- captain selection uses direct controls, not drag;
- dirty status appears after every draft change;
- save clears dirty status;
- external navigation can be cancelled;
- confirming external navigation discards the draft;
- reload/close protection activates only while dirty;
- market closed is read-only;
- ranking exists only under `Classifica Fanta`;
- keyboard focus and `aria-current`, `aria-pressed`, and disabled states are visible and meaningful.

- [ ] **Step 5: Record repository limitation**

This workspace currently does not expose a valid `.git` repository, so the commit steps normally required after each task cannot be executed. Do not initialize a repository or create commits unless the user explicitly requests it.
