import type { FantasyRoster, Team } from "../../types/domain";

// During registration the fee covers the pair, even while the second player is joining.
export function confirmedFantasyTeams<T extends Pick<Team, "competitionId" | "status" | "registrationStatus">>(
  teams: T[], competitionId: string
) {
  return teams.filter(team => team.competitionId === competitionId
    && team.registrationStatus === "confirmed"
    && (team.status === "complete" || team.status === "recruiting"));
}

export type FantasyWizardStep = "teams" | "captain" | "confirm";

export type FantasyDraft = {
  teamIds: string[];
  captainTeamId: string | null;
};

export function buildFantasyDraft(
  teamIds: string[],
  captainTeamId: string | null
): FantasyDraft {
  const uniqueTeamIds = [...new Set(teamIds)];

  return {
    teamIds: uniqueTeamIds,
    captainTeamId: reconcileFantasyCaptain(uniqueTeamIds, captainTeamId)
  };
}

export function reconcileFantasyCaptain(
  teamIds: string[],
  captainTeamId: string | null
): string | null {
  return captainTeamId && teamIds.includes(captainTeamId) ? captainTeamId : null;
}

export function fantasyDraftsEqual(left: FantasyDraft, right: FantasyDraft): boolean {
  const leftIds = [...new Set(left.teamIds)].sort();
  const rightIds = [...new Set(right.teamIds)].sort();

  return left.captainTeamId === right.captainTeamId
    && leftIds.length === rightIds.length
    && leftIds.every((teamId, index) => teamId === rightIds[index]);
}

export function canOpenFantasyStep(
  step: FantasyWizardStep,
  selectedTeamIds: string[],
  requiredCount: number,
  captainTeamId: string | null
): boolean {
  if (step === "teams") return true;

  const uniqueTeamIds = [...new Set(selectedTeamIds)];
  if (uniqueTeamIds.length !== requiredCount) return false;

  return step === "captain"
    || reconcileFantasyCaptain(uniqueTeamIds, captainTeamId) !== null;
}

export function serializeFantasyDraft(draft: FantasyDraft): FantasyDraft {
  const captainTeamId = reconcileFantasyCaptain(draft.teamIds, draft.captainTeamId);
  const teamIds = captainTeamId
    ? [...draft.teamIds.filter((teamId) => teamId !== captainTeamId), captainTeamId]
    : [...draft.teamIds];

  return { teamIds, captainTeamId };
}

export function draftFromRoster(
  roster: FantasyRoster | null | undefined
): FantasyDraft {
  return buildFantasyDraft(roster?.teamIds ?? [], roster?.captainTeamId ?? null);
}

export function shouldConfirmFantasyExit(
  activeTab: string,
  isDirty: boolean,
  nextTab: string
): boolean {
  return activeTab === "fantasy" && isDirty && nextTab !== activeTab;
}

type SyncFantasyDraftStateInput = {
  currentDraft: FantasyDraft;
  previousSavedDraft: FantasyDraft;
  nextSavedDraft: FantasyDraft;
  allowedTeamIds: string[];
  contextChanged: boolean;
  lockClosed: boolean;
};

type SyncFantasyDraftStateResult = {
  nextDraft: FantasyDraft;
  nextBaseline: FantasyDraft;
  shouldResetStep: boolean;
};

export function syncFantasyDraftState({
  currentDraft,
  previousSavedDraft,
  nextSavedDraft,
  allowedTeamIds,
  contextChanged,
  lockClosed
}: SyncFantasyDraftStateInput): SyncFantasyDraftStateResult {
  const currentWasClean = fantasyDraftsEqual(currentDraft, previousSavedDraft);
  const allowedTeamIdSet = new Set(allowedTeamIds);
  const sanitizedCurrentDraft = buildFantasyDraft(
    currentDraft.teamIds.filter((teamId) => allowedTeamIdSet.has(teamId)),
    currentDraft.captainTeamId
  );
  const nextDraft = contextChanged || lockClosed || currentWasClean
    ? nextSavedDraft
    : sanitizedCurrentDraft;

  return {
    nextDraft,
    nextBaseline: nextSavedDraft,
    shouldResetStep: contextChanged
  };
}

export function getFantasySaveStatus(
  hasUnsavedChanges: boolean,
  hasSavedRoster: boolean,
  selectedCount: number,
  requiredCount: number,
  captainTeamId: string | null
): string {
  if (hasUnsavedChanges) {
    return "Modifiche non salvate. Salva per renderle definitive.";
  }
  if (hasSavedRoster) {
    return "Formazione salvata";
  }
  if (selectedCount === requiredCount && captainTeamId) {
    return "Formazione pronta da salvare";
  }
  return "Completa le fasi per salvare la squadra";
}
