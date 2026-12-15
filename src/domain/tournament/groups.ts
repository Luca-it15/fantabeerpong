import type { Team, TournamentSettings } from "../../types/domain";

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }
  return copy;
}

export function getDefaultSettings(): TournamentSettings {
  return {
    id: "",
    name: "Beer Pong Championship",
    format: "groups",
    matchMode: "single",
    groupsCount: 2,
    groupDrawMode: "automatic",
    groupDrawAssignments: {},
    cupsGroups: 6,
    cupsKnockout: 10,
    teamsAdvancing: 2,
    competitionStartAt: null,
    competitionEndAt: null,
    fantasyLockAt: null,
    tableCount: 1,
    tournamentStartedAt: null,
    activeMatchIdsByTable: {},
    competitionStage: "setup",
    visibleKnockoutRound: null,
    teamIds: [],
    maxFantasyTeams: 5,
    captainMultiplier: 2,
    winPoints: 10,
    finalStageGenerated: false
    ,
    qualificationScores: {}
  };
}

export function getGroupLabel(index: number) {
  return `Girone ${String.fromCharCode(65 + index)}`;
}

export function getGroupLabels(groupsCount: number) {
  return Array.from({ length: Math.max(0, groupsCount) }, (_, index) => getGroupLabel(index));
}

export function getGroupCapacityMap(teamCount: number, groupsCount: number) {
  const labels = getGroupLabels(groupsCount);
  const baseSize = groupsCount > 0 ? Math.floor(teamCount / groupsCount) : 0;
  const extraTeams = groupsCount > 0 ? teamCount % groupsCount : 0;
  return new Map(labels.map((label, index) => [label, baseSize + (index < extraTeams ? 1 : 0)]));
}

export function sanitizeGroupDrawAssignments(
  teamIds: string[],
  groupsCount: number,
  assignments: Record<string, string> | undefined
) {
  const capacities = getGroupCapacityMap(teamIds.length, groupsCount);
  const sanitized: Record<string, string> = {};
  const counts = new Map<string, number>();
  teamIds.forEach((teamId) => {
    const groupId = assignments?.[teamId];
    if (!groupId || !capacities.has(groupId)) return;
    const currentCount = counts.get(groupId) ?? 0;
    if (currentCount >= (capacities.get(groupId) ?? 0)) return;
    sanitized[teamId] = groupId;
    counts.set(groupId, currentCount + 1);
  });
  return sanitized;
}

export function getGroupDrawStatus(
  teamIds: string[],
  groupsCount: number,
  assignments: Record<string, string> | undefined
) {
  const sanitized = sanitizeGroupDrawAssignments(teamIds, groupsCount, assignments);
  return [...getGroupCapacityMap(teamIds.length, groupsCount).entries()].map(([groupId, capacity]) => {
    const assignedTeamIds = teamIds.filter((teamId) => sanitized[teamId] === groupId);
    return {
      groupId,
      capacity,
      assignedCount: assignedTeamIds.length,
      remaining: Math.max(0, capacity - assignedTeamIds.length),
      teamIds: assignedTeamIds
    };
  });
}

export function isManualGroupDrawComplete(
  teamIds: string[],
  groupsCount: number,
  assignments: Record<string, string> | undefined
) {
  const sanitized = sanitizeGroupDrawAssignments(teamIds, groupsCount, assignments);
  return teamIds.length > 0 && teamIds.every((teamId) => Boolean(sanitized[teamId]));
}

export function assignTeamToRandomGroup(
  teamId: string,
  teamIds: string[],
  groupsCount: number,
  assignments: Record<string, string> | undefined
) {
  const sanitized = sanitizeGroupDrawAssignments(teamIds, groupsCount, assignments);
  if (sanitized[teamId]) return { groupId: sanitized[teamId], assignments: sanitized };
  const availableGroups = getGroupDrawStatus(teamIds, groupsCount, sanitized)
    .filter((group) => group.remaining > 0)
    .map((group) => group.groupId);
  if (availableGroups.length === 0) {
    throw new Error("Non ci sono piu gironi disponibili per completare l'estrazione.");
  }
  const groupId = availableGroups[Math.floor(Math.random() * availableGroups.length)];
  return { groupId, assignments: { ...sanitized, [teamId]: groupId } };
}

export function applyGroupDrawAssignments(
  teams: Team[],
  teamIds: string[],
  groupsCount: number,
  assignments: Record<string, string> | undefined
) {
  const sanitized = sanitizeGroupDrawAssignments(teamIds, groupsCount, assignments);
  if (!teamIds.every((teamId) => Boolean(sanitized[teamId]))) {
    throw new Error("Completa prima l'estrazione manuale dei gironi.");
  }
  return teams.map((team) => ({ ...team, groupId: sanitized[team.id] ?? null }));
}

export function generateGroupAssignments(teams: Team[], groupsCount: number) {
  return shuffle(teams).map((team, index) => ({
    ...team,
    groupId: getGroupLabel(index % groupsCount)
  }));
}
