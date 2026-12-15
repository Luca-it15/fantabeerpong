import type { CompetitionStage, Team } from "../../types/domain";
import type { PlayerTeam, TeamStatus } from "../../types/teams";

export function normalizeTeamName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("it");
}

export function buildTeamNameReservationKey(value: string) {
  const normalized = normalizeTeamName(value);
  let hash = 2166136261;

  for (let index = 0; index < normalized.length; index += 1) {
    hash ^= normalized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return `name-${(hash >>> 0).toString(16).padStart(8, "0")}-${normalized.length}`;
}

export type TeamShapeError =
  | "team/owner-not-member"
  | "team/too-many-members"
  | "team/duplicate-member"
  | "team/invalid-status";

export function validateTeamShape(team: PlayerTeam): TeamShapeError[] {
  const errors: TeamShapeError[] = [];

  if (!team.memberIds.includes(team.ownerId)) {
    errors.push("team/owner-not-member");
  }

  if (team.memberIds.length > 2) {
    errors.push("team/too-many-members");
  }

  if (new Set(team.memberIds).size !== team.memberIds.length) {
    errors.push("team/duplicate-member");
  }

  if (
    (team.status === "recruiting" && team.memberIds.length !== 1)
    || (team.status === "complete" && team.memberIds.length !== 2)
  ) {
    errors.push("team/invalid-status");
  }

  return errors;
}

export function getTeamAfterMemberLeaves(
  team: PlayerTeam,
  leavingUserId: string
):
  | { action: "delete" }
  | { action: "archive" }
  | {
      action: "keep";
      ownerId: string;
      memberIds: string[];
      status: "recruiting";
    } {
  const remainingMembers = team.memberIds.filter((memberId) => memberId !== leavingUserId);

  if (remainingMembers.length === 0) {
    return team.usedInCompetition ? { action: "archive" } : { action: "delete" };
  }

  return {
    action: "keep",
    ownerId: team.ownerId === leavingUserId ? remainingMembers[0] : team.ownerId,
    memberIds: remainingMembers,
    status: "recruiting"
  };
}

export function getEligibleCompetitionTeams<T extends Pick<PlayerTeam, "competitionId" | "memberIds" | "memberSnapshots" | "status" | "registrationStatus">>(
  teams: T[],
  competitionId: string
) {
  return teams.filter((team) => (
    team.competitionId === competitionId
    && team.status === "complete"
    && team.registrationStatus === "confirmed"
    && team.memberIds.length === 2
    && team.memberSnapshots.length === 2
    && team.memberSnapshots.every((member) => Boolean(member.userId))
  ));
}

type ExclusionReason =
  | "team/competition-started"
  | "team/schedule-generated"
  | "team/wrong-competition"
  | "team/already-unavailable";

export function canExcludeTeam(input: {
  competitionStage: CompetitionStage;
  matchCount: number;
  teamCompetitionId: string;
  activeCompetitionId: string;
  teamStatus: TeamStatus;
}): { allowed: true; reason: null } | { allowed: false; reason: ExclusionReason } {
  if (input.competitionStage !== "setup") {
    return { allowed: false, reason: "team/competition-started" };
  }
  if (input.matchCount > 0) {
    return { allowed: false, reason: "team/schedule-generated" };
  }
  if (input.teamCompetitionId !== input.activeCompetitionId) {
    return { allowed: false, reason: "team/wrong-competition" };
  }
  if (input.teamStatus === "archived" || input.teamStatus === "excluded") {
    return { allowed: false, reason: "team/already-unavailable" };
  }
  return { allowed: true, reason: null };
}

export function getEligibleTournamentTeams(teams: Team[], competitionId: string) {
  return teams.filter((team) => (
    team.competitionId === competitionId
    && team.status === "complete"
    && team.registrationStatus === "confirmed"
    && team.memberIds?.length === 2
    && team.memberSnapshots?.length === 2
    && team.memberSnapshots.every((member) => Boolean(member.userId))
  ));
}

export function buildTeamExclusionPlan(input: {
  team: PlayerTeam;
  competitionTeamIds: string[];
  requests: Array<{
    id: string;
    teamId: string;
    requesterId: string;
    status: string;
  }>;
}) {
  const releasedMemberIds = new Set(input.team.memberIds);

  return {
    formerMemberIds: [...input.team.memberIds],
    formerMemberSnapshots: [...input.team.memberSnapshots],
    nextCompetitionTeamIds: input.competitionTeamIds.filter((teamId) => teamId !== input.team.id),
    requestIdsToExpire: input.requests
      .filter((request) => (
        request.status === "pending"
        && (request.teamId === input.team.id || releasedMemberIds.has(request.requesterId))
      ))
      .map((request) => request.id)
  };
}
