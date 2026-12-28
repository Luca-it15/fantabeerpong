import type {
  HallOfFameSnapshot,
  FantasyRoster,
  Player,
  Team,
  TeamPlayerSummary,
  TournamentSettings
} from "../../types/domain";
import { getDefaultSettings, sanitizeGroupDrawAssignments } from "../../utils/tournament";
import { buildFullName, buildPlayerLabel, normalizeList, normalizeText } from "../../utils/text";
import { getChampionsEliminationError, isQualificationScore } from "../../domain/tournament/championsLeague";

export function buildPlayerSortName(firstName: string, lastName: string) {
  return normalizeText(`${lastName} ${firstName}`);
}

function normalizePlayerSummary(summary: Partial<TeamPlayerSummary>): TeamPlayerSummary {
  const fullName = normalizeText(summary.fullName);
  const nickname = normalizeText(summary.nickname);
  return {
    id: normalizeText(summary.id),
    fullName,
    nickname: nickname || null,
    profileImageUrl: normalizeText(summary.profileImageUrl) || null,
    label: normalizeText(summary.label) || buildPlayerLabel({ fullName, nickname })
  };
}

export function normalizePlayerData(playerId: string, raw: Partial<Player>): Player {
  const firstName = normalizeText(raw.firstName);
  const lastName = normalizeText(raw.lastName);
  const nickname = normalizeText(raw.nickname);
  const fullName = normalizeText(raw.fullName) || buildFullName(firstName, lastName);
  return {
    id: playerId,
    firstName,
    lastName,
    nickname: nickname || null,
    profileImageUrl: normalizeText(raw.profileImageUrl) || null,
    fullName,
    sortName: normalizeText(raw.sortName) || buildPlayerSortName(firstName, lastName),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
}

type RawMemberSnapshot = {
  userId?: string | null;
  legacyPlayerId?: string | null;
  displayName?: string;
  profileImageUrl?: string | null;
};

export function normalizeTeamData(teamId: string, raw: Omit<Partial<Team>, "memberSnapshots" | "formerMemberSnapshots"> & {
  players?: string[];
  memberSnapshots?: RawMemberSnapshot[];
  formerMemberSnapshots?: RawMemberSnapshot[];
}): Team {
  const playerSummaries = Array.isArray(raw.playerSummaries) && raw.playerSummaries.length > 0
    ? raw.playerSummaries.map(normalizePlayerSummary)
    : Array.isArray(raw.memberSnapshots) && raw.memberSnapshots.length > 0
      ? raw.memberSnapshots.map((member, index) => normalizePlayerSummary({
          id: member.userId ?? member.legacyPlayerId ?? `${teamId}-${index + 1}`,
          fullName: member.displayName ?? "Giocatore",
          profileImageUrl: member.profileImageUrl ?? null,
          label: member.displayName ?? "Giocatore"
        }))
      : normalizeList(raw.players ?? []).map((fullName, index) => normalizePlayerSummary({
          id: `${teamId}-${index + 1}`,
          fullName,
          label: buildPlayerLabel({ fullName })
        }));
  const playerIds = Array.isArray(raw.playerIds) && raw.playerIds.length > 0
    ? normalizeList(raw.playerIds)
    : Array.isArray(raw.memberIds) && raw.memberIds.length > 0
      ? normalizeList(raw.memberIds)
      : playerSummaries.map((summary) => summary.id);
  return {
    id: teamId,
    name: normalizeText(raw.name),
    competitionId: normalizeText(raw.competitionId) || undefined,
    playerIds,
    playerSummaries,
    groupId: raw.groupId ?? null,
    imageUrl: raw.imageUrl ?? null,
    ownerId: raw.ownerId,
    memberIds: raw.memberIds,
    memberSnapshots: raw.memberSnapshots?.map((member) => ({
      userId: member.userId ?? null,
      legacyPlayerId: member.legacyPlayerId ?? null,
      displayName: normalizeText(member.displayName) || "Giocatore",
      profileImageUrl: normalizeText(member.profileImageUrl) || null
    })),
    status: raw.status,
    motto: typeof raw.motto === "string" ? raw.motto.trim() : "",
    registrationStatus: raw.registrationStatus ?? "pending",
    confirmedBy: raw.confirmedBy ?? null,
    confirmedAt: raw.confirmedAt ?? null,
    usedInCompetition: raw.usedInCompetition,
    formerMemberIds: raw.formerMemberIds,
    formerMemberSnapshots: raw.formerMemberSnapshots?.map((member) => ({
      userId: member.userId ?? null,
      legacyPlayerId: member.legacyPlayerId ?? null,
      displayName: normalizeText(member.displayName) || "Giocatore",
      profileImageUrl: normalizeText(member.profileImageUrl) || null
    })),
    excludedAt: raw.excludedAt ?? null,
    excludedBy: raw.excludedBy ?? null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
}

export function normalizeCompetitionData(
  competitionId: string,
  raw: Partial<TournamentSettings>
): TournamentSettings {
  const defaults = getDefaultSettings();
  const teamIds = normalizeList(raw.teamIds ?? []);
  const groupsCount = raw.groupsCount ?? defaults.groupsCount;
  const mergeShootout = raw.doubleShootout && raw.competitionStage === "setup";
  const format = mergeShootout ? "groups" : raw.format ?? defaults.format;
  const tableCount = Number.isInteger(raw.tableCount) && (raw.tableCount as number) > 0
    ? raw.tableCount as number
    : defaults.tableCount;
  const activeMatchIdsByTable = Object.fromEntries(
    Object.entries(raw.activeMatchIdsByTable ?? {}).flatMap(([tableKey, rawMatchId]) => {
      const tableNumber = Number(tableKey);
      const matchId = typeof rawMatchId === "string" ? normalizeText(rawMatchId) : "";
      const isValidTableKey =
        Number.isInteger(tableNumber) &&
        tableKey === String(tableNumber) &&
        tableNumber >= 1 &&
        tableNumber <= tableCount;
      return isValidTableKey && matchId ? [[tableKey, matchId]] : [];
    })
  );
  const tournamentStartedAt = normalizeText(raw.tournamentStartedAt) || null;
  return {
    ...defaults,
    ...raw,
    id: competitionId,
    ...(mergeShootout ? { format: "groups" as const, doubleQualification: true, doubleShootout: false,
      groupDrawMode: "automatic" as const, matchMode: "single" as const } : {}),
    // Legacy setup documents include a default or inherited format.
    formatConfirmed: (raw.format === "groups" || raw.format === "knockout")
      && (raw.formatConfirmed ?? (raw.competitionStage ?? "setup") !== "setup"),
    name: normalizeText(raw.name),
    competitionStartAt: raw.competitionStartAt ?? null,
    competitionEndAt: raw.competitionEndAt ?? null,
    fantasyLockAt: raw.fantasyLockAt ?? null,
    tableCount,
    tournamentStartedAt,
    activeMatchIdsByTable,
    qualificationScores: Object.fromEntries(
      Object.entries(raw.qualificationScores ?? {}).flatMap(([teamId, score]) =>
        isQualificationScore(score)
          ? [[teamId, score]]
          : []
      )
    ),
    championsEliminatedTeams: getChampionsEliminationError(raw.championsEliminatedTeams)
      ? null : raw.championsEliminatedTeams ?? null,
    teamsAdvancing: format === "groups" ? 2 : raw.teamsAdvancing ?? defaults.teamsAdvancing,
    teamIds,
    groupDrawAssignments: sanitizeGroupDrawAssignments(teamIds, groupsCount, raw.groupDrawAssignments)
  };
}

export function normalizeFantasyRoster(raw: FantasyRoster): FantasyRoster {
  return {
    ...raw,
    displayName: normalizeText(raw.displayName),
    teamIds: normalizeList(raw.teamIds ?? []),
    captainTeamId: raw.captainTeamId ?? null
  };
}

export function normalizeHallOfFameSnapshot(
  snapshotId: string,
  raw: Partial<HallOfFameSnapshot>
): HallOfFameSnapshot {
  const normalizeTeamSnapshot = (team: HallOfFameSnapshot["beerPongPodium"][number]["team"]) => ({
    id: normalizeText(team?.id),
    name: normalizeText(team?.name),
    imageUrl: normalizeText(team?.imageUrl) || null,
    players: Array.isArray(team?.players)
      ? team.players.map((player) => ({
          id: normalizeText(player.id),
          displayName: normalizeText(player.displayName) || "Giocatore",
          profileImageUrl: normalizeText(player.profileImageUrl) || null
        }))
      : []
  });

  return {
    id: snapshotId,
    competitionId: normalizeText(raw.competitionId) || snapshotId,
    competitionName: normalizeText(raw.competitionName),
    editionNumber: Number(raw.editionNumber) || 0,
    completedAt: raw.completedAt ?? null,
    beerPongPodium: Array.isArray(raw.beerPongPodium)
      ? raw.beerPongPodium.map((entry) => ({
          placement: entry.placement,
          team: normalizeTeamSnapshot(entry.team)
        }))
      : [],
    fantasyPodium: Array.isArray(raw.fantasyPodium)
      ? raw.fantasyPodium.map((entry) => ({
          placement: entry.placement,
          ownerId: normalizeText(entry.ownerId),
          displayName: normalizeText(entry.displayName) || "Squadra Fanta",
          points: Number(entry.points) || 0,
          captainTeam: entry.captainTeam ? normalizeTeamSnapshot(entry.captainTeam) : null,
          picks: Array.isArray(entry.picks) ? entry.picks.map(normalizeTeamSnapshot) : []
        }))
      : [],
    createdAt: raw.createdAt
  };
}
