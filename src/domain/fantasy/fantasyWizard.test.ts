import { describe, expect, it } from "vitest";
import {
  confirmedFantasyTeams,
  buildFantasyDraft,
  canOpenFantasyStep,
  draftFromRoster,
  fantasyDraftsEqual,
  getFantasySaveStatus,
  reconcileFantasyCaptain,
  serializeFantasyDraft,
  shouldConfirmFantasyExit,
  syncFantasyDraftState
} from "./fantasyWizard";

describe("fantasy wizard draft rules", () => {
  it("deduplicates selected teams and accepts only a selected captain", () => {
    expect(buildFantasyDraft(["a", "b", "a"], "a")).toEqual({
      teamIds: ["a", "b"],
      captainTeamId: "a"
    });
    expect(buildFantasyDraft(["a", "b"], "c")).toEqual({
      teamIds: ["a", "b"],
      captainTeamId: null
    });
  });

  it("ignores non-captain ordering when comparing drafts", () => {
    expect(fantasyDraftsEqual(
      buildFantasyDraft(["a", "b", "c"], "c"),
      buildFantasyDraft(["b", "a", "c"], "c")
    )).toBe(true);
  });

  it("detects changes to the captain or selected-team set", () => {
    expect(fantasyDraftsEqual(
      buildFantasyDraft(["a", "b", "c"], "c"),
      buildFantasyDraft(["a", "b", "c"], "b")
    )).toBe(false);
    expect(fantasyDraftsEqual(
      buildFantasyDraft(["a", "b", "c"], "c"),
      buildFantasyDraft(["a", "b", "d"], null)
    )).toBe(false);
  });

  it("normalizes duplicate team ids when comparing structural drafts", () => {
    expect(fantasyDraftsEqual(
      { teamIds: ["a", "b", "a"], captainTeamId: "b" },
      { teamIds: ["b", "a"], captainTeamId: "b" }
    )).toBe(true);
  });

  it("clears the captain when that team is removed", () => {
    expect(reconcileFantasyCaptain(["a", "b"], "c")).toBeNull();
    expect(reconcileFantasyCaptain(["a", "b"], "b")).toBe("b");
  });

  it("unlocks steps only after their prerequisites are complete", () => {
    expect(canOpenFantasyStep("teams", ["a", "b"], 5, null)).toBe(true);
    expect(canOpenFantasyStep("captain", ["a", "b"], 5, null)).toBe(false);
    expect(canOpenFantasyStep("captain", ["a", "b", "c", "d", "e", "f"], 5, null)).toBe(false);
    expect(canOpenFantasyStep("captain", ["a", "b", "c", "d", "e"], 5, null)).toBe(true);
    expect(canOpenFantasyStep("confirm", ["a", "b", "c", "d", "e"], 5, null)).toBe(false);
    expect(canOpenFantasyStep("confirm", ["a", "b", "c", "d", "e"], 5, "b")).toBe(true);
  });

  it("uses unique selections and requires the captain to be selected", () => {
    expect(canOpenFantasyStep("captain", ["a", "b", "c", "d", "d"], 5, null)).toBe(false);
    expect(canOpenFantasyStep("confirm", ["a", "b", "c", "d", "e"], 5, "missing")).toBe(false);
  });

  it("serializes the captain last for backward compatibility", () => {
    expect(serializeFantasyDraft(buildFantasyDraft(["c", "a", "b"], "a"))).toEqual({
      teamIds: ["c", "b", "a"],
      captainTeamId: "a"
    });
  });

  it("builds a normalized draft from a saved roster", () => {
    expect(draftFromRoster({
      ownerId: "owner-1",
      displayName: "Player",
      teamIds: ["a", "b", "a"],
      captainTeamId: "b"
    })).toEqual({
      teamIds: ["a", "b"],
      captainTeamId: "b"
    });
    expect(draftFromRoster(null)).toEqual({
      teamIds: [],
      captainTeamId: null
    });
  });

  it("asks for confirmation only when leaving a dirty fantasy tab", () => {
    expect(shouldConfirmFantasyExit("fantasy", true, "tournament")).toBe(true);
    expect(shouldConfirmFantasyExit("fantasy", true, "fantasy")).toBe(false);
    expect(shouldConfirmFantasyExit("fantasy", false, "tournament")).toBe(false);
    expect(shouldConfirmFantasyExit("tournament", true, "fantasy")).toBe(false);
  });

  it("initializes the saved draft when the fantasy context changes", () => {
    const nextSavedDraft = buildFantasyDraft(["c", "d"], "d");

    expect(syncFantasyDraftState({
      currentDraft: buildFantasyDraft(["a", "b"], "b"),
      previousSavedDraft: buildFantasyDraft(["a"], "a"),
      nextSavedDraft,
      allowedTeamIds: ["c", "d"],
      contextChanged: true,
      lockClosed: false
    })).toEqual({
      nextDraft: nextSavedDraft,
      nextBaseline: nextSavedDraft,
      shouldResetStep: true
    });
  });

  it("preserves a valid dirty draft when a same-context snapshot arrives", () => {
    const currentDraft = buildFantasyDraft(["a", "c"], "c");
    const nextSavedDraft = buildFantasyDraft(["a", "b"], "b");

    expect(syncFantasyDraftState({
      currentDraft,
      previousSavedDraft: buildFantasyDraft(["a"], "a"),
      nextSavedDraft,
      allowedTeamIds: ["a", "b", "c"],
      contextChanged: false,
      lockClosed: false
    })).toEqual({
      nextDraft: currentDraft,
      nextBaseline: nextSavedDraft,
      shouldResetStep: false
    });
  });

  it("aligns a clean draft to a post-save snapshot", () => {
    const previousSavedDraft = buildFantasyDraft(["a", "b"], "b");
    const nextSavedDraft = buildFantasyDraft(["a", "b", "c"], "c");

    expect(syncFantasyDraftState({
      currentDraft: previousSavedDraft,
      previousSavedDraft,
      nextSavedDraft,
      allowedTeamIds: ["a", "b", "c"],
      contextChanged: false,
      lockClosed: false
    }).nextDraft).toEqual(nextSavedDraft);
  });

  it("forces the saved draft when the market transitions from open to locked", () => {
    const dirtyDraft = buildFantasyDraft(["a", "c"], "c");
    const previousSavedDraft = buildFantasyDraft(["a"], "a");
    const nextSavedDraft = buildFantasyDraft(["a", "b"], "b");
    const openState = syncFantasyDraftState({
      currentDraft: dirtyDraft,
      previousSavedDraft,
      nextSavedDraft,
      allowedTeamIds: ["a", "b", "c"],
      contextChanged: false,
      lockClosed: false
    });

    expect(openState.nextDraft).toEqual(dirtyDraft);
    expect(syncFantasyDraftState({
      currentDraft: openState.nextDraft,
      previousSavedDraft,
      nextSavedDraft,
      allowedTeamIds: ["a", "b", "c"],
      contextChanged: false,
      lockClosed: true
    }).nextDraft).toEqual(nextSavedDraft);
  });

  it("filters invalid allowed team ids from a preserved dirty draft", () => {
    expect(syncFantasyDraftState({
      currentDraft: buildFantasyDraft(["a", "removed"], "removed"),
      previousSavedDraft: buildFantasyDraft(["a"], "a"),
      nextSavedDraft: buildFantasyDraft(["a"], "a"),
      allowedTeamIds: ["a", "b"],
      contextChanged: false,
      lockClosed: false
    }).nextDraft).toEqual({
      teamIds: ["a"],
      captainTeamId: null
    });
  });

  it("describes incomplete, dirty, ready, and saved fantasy drafts", () => {
    expect(getFantasySaveStatus(false, false, 0, 2, null))
      .toBe("Completa le fasi per salvare la squadra");
    expect(getFantasySaveStatus(true, true, 2, 2, "a"))
      .toBe("Modifiche non salvate. Salva per renderle definitive.");
    expect(getFantasySaveStatus(false, false, 2, 2, "a"))
      .toBe("Formazione pronta da salvare");
    expect(getFantasySaveStatus(false, true, 2, 2, "a"))
      .toBe("Formazione salvata");
  });
});

it("offers all confirmed registrations before the draw, independently of the five roster slots", () => {
  const pair = { competitionId: "current", status: "complete", registrationStatus: "confirmed" } as const;
  const pairs = Array.from({ length: 5 }, () => pair);
  const solo = { ...pair, status: "recruiting" } as const;
  const confirmed = [...pairs, ...Array.from({ length: 6 }, () => solo)];
  expect(confirmedFantasyTeams([
    ...confirmed,
    { ...pair, registrationStatus: "pending" },
    { ...solo, registrationStatus: "pending" },
    { ...pair, competitionId: "past" },
    { ...pair, status: "archived" },
    { ...pair, status: "excluded" }
  ], "current")).toEqual(confirmed);
});
