import { validateOfficialResultInput } from "./matchResultRules.js";
import {
  isServerMatchLive,
  selectServerActiveMatchesByTable
} from "./tournamentTableEngine.js";

export type OfficialResultSource = "player-approved" | "admin" | "marker";
export type ServerMatchStage = "group" | "shotout" | "knockout";
export type ServerMatchStatus = "scheduled" | "completed" | "bye";
export type ServerCompetitionStage = "setup" | "groups" | "shotout" | "knockout" | "completed";

export interface ServerMatch {
  id: string;
  stage: ServerMatchStage;
  stageLabel: string;
  roundOrder: number;
  pairOrder: number;
  leg: number;
  groupId: string | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  status: ServerMatchStatus;
  nextMatchId: string | null;
  nextSlot: "home" | "away" | null;
  homeSeedLabel?: string | null;
  awaySeedLabel?: string | null;
  timerStartedAt?: string | null;
  timerDurationSeconds?: number | null;
  completedAt?: string | null;
  createdAt?: string;
  resultVersion?: number;
  resultSource?: OfficialResultSource | null;
  resultEnteredByUserId?: string | null;
  resultApprovedByUserId?: string | null;
  resultUpdatedAt?: string | null;
  activeResultProposalId?: string | null;
  resultProposalStatus?: "pending" | "approved" | "rejected" | "superseded" | null;
  tableNumber: number | null;
  tableOrder: number | null;
}

export interface ServerTournamentSettings {
  format: "knockout" | "groups";
  matchMode: "single" | "double";
  groupsCount: number;
  teamsAdvancing: number;
  competitionStage: ServerCompetitionStage;
  finalStageGenerated: boolean;
  visibleKnockoutRound: number | null;
  tableCount: number;
  tournamentStartedAt: string | null;
  activeMatchIdsByTable: Record<string, string>;
  qualificationScores: Record<string, number>;
}

export interface ServerTeam {
  id: string;
  name: string;
  groupId: string | null;
}

export interface OfficialResultValue {
  homeScore: number;
  awayScore: number | null;
  winnerTeamId: string;
}

export interface ResultActor {
  userId: string;
}

export interface PendingResultProposal {
  id: string;
  status: "pending" | "approved" | "rejected" | "superseded";
  proposerUserId: string;
  proposerTeamId: string;
}

export interface ResultSnapshot {
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  completedAt: string | null;
}

export interface ResultHistoryEntry {
  id: string;
  matchId: string;
  resultVersion: number;
  previousResult: ResultSnapshot;
  nextResult: ResultSnapshot;
  changedByUserId: string;
  source: OfficialResultSource;
  reason: string | null;
  changedAt: string;
}

export interface ApplyOfficialResultOutput {
  matches: ServerMatch[];
  competitionPatch: Record<string, unknown> | null;
  proposalPatch: Record<string, unknown> | null;
  historyEntry: ResultHistoryEntry | null;
}

type OfficialMatchStateInput = {
  match: ServerMatch;
  result: OfficialResultValue;
  source: OfficialResultSource;
  actor: ResultActor;
  proposal?: PendingResultProposal | null;
  completedAt: string;
};

function assertOfficialResult(match: ServerMatch, result: OfficialResultValue): void {
  if (match.stage === "shotout" && match.homeTeamId && !match.awayTeamId) {
    if (
      !Number.isInteger(result.homeScore)
      || result.homeScore < 0
      || result.winnerTeamId !== match.homeTeamId
    ) {
      throw new Error("match/invalid-score");
    }
    return;
  }

  if (!match.homeTeamId || !match.awayTeamId) {
    throw new Error("match/unassigned-team");
  }

  if (result.awayScore === null) {
    throw new Error("match/invalid-score");
  }

  const validationError = validateOfficialResultInput({
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeScore: result.homeScore,
    awayScore: result.awayScore,
    winnerTeamId: result.winnerTeamId
  });

  if (validationError) {
    throw new Error(validationError);
  }
}

export function buildOfficialMatchState(input: OfficialMatchStateInput): ServerMatch {
  assertOfficialResult(input.match, input.result);

  const isPlayerApproved = input.source === "player-approved";
  if (isPlayerApproved && (!input.proposal || input.proposal.status !== "pending")) {
    throw new Error("match/pending-proposal-required");
  }

  return {
    ...input.match,
    homeScore: input.result.homeScore,
    awayScore: input.match.stage === "shotout" && !input.match.awayTeamId
      ? null
      : input.result.awayScore,
    winnerTeamId: input.result.winnerTeamId,
    status: "completed",
    timerStartedAt: null,
    completedAt: input.completedAt,
    resultVersion: (input.match.resultVersion ?? 0) + 1,
    resultSource: input.source,
    resultEnteredByUserId: isPlayerApproved
      ? input.proposal?.proposerUserId ?? null
      : input.actor.userId,
    resultApprovedByUserId: isPlayerApproved ? input.actor.userId : null,
    resultUpdatedAt: input.completedAt,
    activeResultProposalId: null,
    resultProposalStatus: isPlayerApproved
      ? "approved"
      : input.proposal?.status === "pending"
        ? "superseded"
        : null
  };
}

function snapshotResult(match: ServerMatch): ResultSnapshot {
  return {
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    winnerTeamId: match.winnerTeamId,
    completedAt: match.completedAt ?? null
  };
}

export function buildResultHistoryEntry(input: {
  previousMatch: ServerMatch;
  nextMatch: ServerMatch;
  actor: ResultActor;
  source: OfficialResultSource;
  changedAt: string;
  reason?: string | null;
}): ResultHistoryEntry {
  const version = input.nextMatch.resultVersion ?? 1;
  return {
    id: `version-${version}`,
    matchId: input.nextMatch.id,
    resultVersion: version,
    previousResult: snapshotResult(input.previousMatch),
    nextResult: snapshotResult(input.nextMatch),
    changedByUserId: input.actor.userId,
    source: input.source,
    reason: input.reason ?? null,
    changedAt: input.changedAt
  };
}

function getSeriesWinner(series: ServerMatch[]): string | null {
  if (series.some((match) => match.status !== "completed")) return null;

  const wins = new Map<string, number>();
  const scores = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) return null;
    wins.set(match.winnerTeamId, (wins.get(match.winnerTeamId) ?? 0) + 1);
    scores.set(match.homeTeamId, (scores.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scores.set(match.awayTeamId, (scores.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));
    if (match.leg === 2) secondLegWinner = match.winnerTeamId;
  }

  const [firstTeam, secondTeam] = [...scores.keys()];
  if (!firstTeam || !secondTeam) return null;

  const firstWins = wins.get(firstTeam) ?? 0;
  const secondWins = wins.get(secondTeam) ?? 0;
  if (firstWins !== secondWins) return firstWins > secondWins ? firstTeam : secondTeam;

  const firstScore = scores.get(firstTeam) ?? 0;
  const secondScore = scores.get(secondTeam) ?? 0;
  if (firstScore !== secondScore) return firstScore > secondScore ? firstTeam : secondTeam;
  return secondLegWinner;
}

function seriesKey(match: Pick<ServerMatch, "roundOrder" | "pairOrder">): string {
  return `${match.roundOrder}-${match.pairOrder}`;
}

function resetSeriesResult(series: ServerMatch[]): void {
  for (const match of series) {
    match.homeScore = null;
    match.awayScore = null;
    match.completedAt = null;
    if (match.homeTeamId && match.awayTeamId) {
      match.status = "scheduled";
      match.winnerTeamId = null;
    } else if (match.homeTeamId || match.awayTeamId) {
      match.status = "bye";
      match.winnerTeamId = match.homeTeamId ?? match.awayTeamId;
    } else {
      match.status = "scheduled";
      match.winnerTeamId = null;
    }
  }
}

function clearDerivedSlot(match: ServerMatch, slot: "home" | "away"): void {
  if (slot === "home") {
    match.homeTeamId = null;
    match.homeTeamName = match.homeSeedLabel ?? "Da definire";
  } else {
    match.awayTeamId = null;
    match.awayTeamName = match.awaySeedLabel ?? "Da definire";
  }
}

function getTargetSlot(baseSlot: "home" | "away", leg: number): "home" | "away" {
  if (leg !== 2) return baseSlot;
  return baseSlot === "home" ? "away" : "home";
}

export function resolveServerKnockoutAdvancement(matches: ServerMatch[]): ServerMatch[] {
  const originalById = new Map(matches.map((match) => [match.id, match]));
  const updates = new Map(matches.map((match) => [match.id, { ...match }]));
  const sorted = [...updates.values()].sort((left, right) =>
    left.roundOrder - right.roundOrder
    || left.pairOrder - right.pairOrder
    || left.leg - right.leg
  );
  const seriesByKey = new Map<string, ServerMatch[]>();

  for (const current of sorted.filter((match) => match.stage === "knockout")) {
    const key = seriesKey(current);
    const series = seriesByKey.get(key) ?? [];
    series.push(current);
    seriesByKey.set(key, series);
  }

  const incomingSlots = new Map<string, Set<"home" | "away">>();
  const targetSeriesBySource = new Map<string, string>();

  for (const [sourceKey, series] of seriesByKey) {
    const ordered = [...series].sort((left, right) => left.leg - right.leg);
    const reference = ordered[0];
    if (!reference.nextMatchId || !reference.nextSlot) continue;
    const exactTarget = updates.get(reference.nextMatchId);
    if (!exactTarget || exactTarget.stage !== "knockout") continue;
    const targetKey = seriesKey(exactTarget);
    targetSeriesBySource.set(sourceKey, targetKey);
    const slots = incomingSlots.get(targetKey) ?? new Set<"home" | "away">();
    slots.add(reference.nextSlot);
    incomingSlots.set(targetKey, slots);
  }

  for (const [targetKey, slots] of incomingSlots) {
    const targetSeries = [...(seriesByKey.get(targetKey) ?? [])]
      .sort((left, right) => left.leg - right.leg);
    for (const match of targetSeries) {
      for (const slot of slots) {
        clearDerivedSlot(match, getTargetSlot(slot, match.leg));
      }
    }
  }

  for (const [sourceKey, series] of [...seriesByKey.entries()].sort(([, left], [, right]) => {
    const leftReference = left[0];
    const rightReference = right[0];
    return leftReference.roundOrder - rightReference.roundOrder
      || leftReference.pairOrder - rightReference.pairOrder;
  })) {
    const participantsChanged = series.some((match) => {
      const original = originalById.get(match.id);
      return !original
        || original.homeTeamId !== match.homeTeamId
        || original.awayTeamId !== match.awayTeamId;
    });
    if (participantsChanged) resetSeriesResult(series);

    const ordered = [...series].sort((left, right) => left.leg - right.leg);
    const reference = ordered[0];
    const winner = reference.status === "bye"
      ? reference.homeTeamId ?? reference.awayTeamId
      : getSeriesWinner(ordered);
    const targetKey = targetSeriesBySource.get(sourceKey);
    if (!winner || !targetKey || !reference.nextSlot) continue;
    const targetSeries = [...(seriesByKey.get(targetKey) ?? [])]
      .sort((left, right) => left.leg - right.leg);
    const winnerName = reference.homeTeamId === winner
      ? reference.homeTeamName
      : reference.awayTeamId === winner
        ? reference.awayTeamName
        : "";

    for (const next of targetSeries) {
      const targetSlot = getTargetSlot(reference.nextSlot, next.leg);
      if (targetSlot === "home") {
        next.homeTeamId = winner;
        next.homeTeamName = winnerName;
      } else {
        next.awayTeamId = winner;
        next.awayTeamName = winnerName;
      }
    }
  }

  return matches.map((match) => updates.get(match.id) as ServerMatch);
}

type Standing = {
  teamId: string;
  teamName: string;
  groupId: string;
  points: number;
  wins: number;
  scored: number;
  conceded: number;
};

type MiniStanding = {
  wins: number;
  scored: number;
  conceded: number;
};

function compareStandingsByFallback(left: Standing, right: Standing): number {
  return left.teamName.localeCompare(right.teamName, "it");
}

function createMiniStanding(): MiniStanding {
  return { wins: 0, scored: 0, conceded: 0 };
}

function accumulateMiniStandings(
  matches: ServerMatch[],
  teamIds: Set<string>
): Map<string, MiniStanding> {
  const standings = new Map<string, MiniStanding>();
  teamIds.forEach((teamId) => standings.set(teamId, createMiniStanding()));

  for (const match of matches) {
    if (
      !match.homeTeamId
      || !match.awayTeamId
      || !teamIds.has(match.homeTeamId)
      || !teamIds.has(match.awayTeamId)
    ) {
      continue;
    }

    const home = standings.get(match.homeTeamId) ?? createMiniStanding();
    const away = standings.get(match.awayTeamId) ?? createMiniStanding();

    if (match.status === "completed") {
      const homeScore = match.homeScore ?? 0;
      const awayScore = match.awayScore ?? 0;
      home.scored += homeScore;
      home.conceded += awayScore;
      away.scored += awayScore;
      away.conceded += homeScore;

      if (match.winnerTeamId === match.homeTeamId) home.wins += 1;
      if (match.winnerTeamId === match.awayTeamId) away.wins += 1;
    }

    standings.set(match.homeTeamId, home);
    standings.set(match.awayTeamId, away);
  }

  return standings;
}

function baseStandings(teams: ServerTeam[], matches: ServerMatch[]): Standing[] {
  const teamLookup = new Map(teams.map((team) => [team.id, team]));
  const standings = new Map<string, Standing>();

  for (const match of matches.filter((item) => item.stage === "group" && item.homeTeamId && item.awayTeamId)) {
    const homeId = match.homeTeamId as string;
    const awayId = match.awayTeamId as string;
    const groupId = match.groupId ?? match.stageLabel;

    if (!standings.has(homeId)) {
      standings.set(homeId, {
        teamId: homeId,
        teamName: teamLookup.get(homeId)?.name ?? match.homeTeamName,
        groupId,
        points: 0,
        wins: 0,
        scored: 0,
        conceded: 0
      });
    }
    if (!standings.has(awayId)) {
      standings.set(awayId, {
        teamId: awayId,
        teamName: teamLookup.get(awayId)?.name ?? match.awayTeamName,
        groupId,
        points: 0,
        wins: 0,
        scored: 0,
        conceded: 0
      });
    }
    if (match.status !== "completed") continue;

    const home = standings.get(homeId) as Standing;
    const away = standings.get(awayId) as Standing;
    home.scored += match.homeScore ?? 0;
    home.conceded += match.awayScore ?? 0;
    away.scored += match.awayScore ?? 0;
    away.conceded += match.homeScore ?? 0;
    if (match.winnerTeamId === homeId) {
      home.wins += 1;
      home.points += 3;
    } else if (match.winnerTeamId === awayId) {
      away.wins += 1;
      away.points += 3;
    }
  }

  return [...standings.values()];
}

function hasCompletedGroupStage(matches: ServerMatch[], settings: ServerTournamentSettings): boolean {
  const groupMatches = matches.filter((match) => match.stage === "group");
  return settings.format === "groups"
    && groupMatches.length > 0
    && groupMatches.every((match) => match.status === "completed");
}

function requiredShotoutGroups(
  teams: ServerTeam[],
  matches: ServerMatch[],
  settings: ServerTournamentSettings
): Array<{ groupId: string; teamIds: string[] }> {
  if (!hasCompletedGroupStage(matches, settings)) return [];

  const grouped = new Map<string, Standing[]>();
  for (const row of baseStandings(teams, matches)) {
    const rows = grouped.get(row.groupId) ?? [];
    rows.push(row);
    grouped.set(row.groupId, rows);
  }

  const required: Array<{ groupId: string; teamIds: string[] }> = [];
  for (const [groupId, rows] of [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right, "it"))) {
    const ordered = [...rows].sort((left, right) =>
      right.points - left.points
      || (settings.qualificationScores[right.teamId] ?? 0) - (settings.qualificationScores[left.teamId] ?? 0)
      || left.teamName.localeCompare(right.teamName, "it")
    );
    for (let index = 0; index < ordered.length;) {
      const tieStartIndex = index;
      const points = ordered[index].points;
      const qualificationScore = settings.qualificationScores[ordered[index].teamId] ?? 0;
      const tied: Standing[] = [];
      while (
        index < ordered.length
        && ordered[index].points === points
        && (settings.qualificationScores[ordered[index].teamId] ?? 0) === qualificationScore
      ) {
        tied.push(ordered[index]);
        index += 1;
      }
      if (tied.length >= 2 && tieStartIndex < 16) {
        required.push({ groupId, teamIds: tied.map((row) => row.teamId) });
      }
    }
  }
  return required;
}

function shotoutId(groupId: string, order: number): string {
  const slug = groupId.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "group";
  return `shotout-${slug}-${order}-1`;
}

function synchronizeShotouts(
  matches: ServerMatch[],
  teams: ServerTeam[],
  settings: ServerTournamentSettings
): ServerMatch[] {
  const kept = matches.filter((match) => match.stage !== "shotout");
  const required = requiredShotoutGroups(teams, matches, settings);
  if (required.length === 0) return kept;

  const teamLookup = new Map(teams.map((team) => [team.id, team]));
  const existing = new Map(matches.filter((match) => match.stage === "shotout").map((match) => [match.id, match]));
  let attemptOrder = 0;
  const generated = required.flatMap((group, groupIndex) => {
    const orderedTeams = group.teamIds
      .map((teamId) => teamLookup.get(teamId))
      .filter((team): team is ServerTeam => Boolean(team));
    if (orderedTeams.length < 2) return [];
    const label = `Shoutout tra ${orderedTeams.map((team) => team.name).join(", ").replace(/, ([^,]*)$/, " e $1")}`;

    return orderedTeams.map((home, index): ServerMatch => {
      attemptOrder += 1;
      const id = shotoutId(group.groupId, attemptOrder);
      const previous = existing.get(id);
      return {
        id,
        stage: "shotout",
        stageLabel: label,
        roundOrder: groupIndex + 1,
        pairOrder: index + 1,
        leg: 1,
        groupId: group.groupId,
        homeTeamId: home.id,
        awayTeamId: null,
        homeTeamName: home.name,
        awayTeamName: "",
        homeScore: previous?.homeScore ?? null,
        awayScore: null,
        winnerTeamId: previous?.winnerTeamId ?? null,
        status: previous?.status ?? "scheduled",
        nextMatchId: null,
        nextSlot: null,
        homeSeedLabel: null,
        awaySeedLabel: null,
        timerStartedAt: previous?.timerStartedAt ?? null,
        timerDurationSeconds: previous?.timerDurationSeconds ?? 60,
        completedAt: previous?.completedAt ?? null,
        createdAt: previous?.createdAt,
        resultVersion: previous?.resultVersion,
        resultSource: previous?.resultSource,
        resultEnteredByUserId: previous?.resultEnteredByUserId,
        resultApprovedByUserId: previous?.resultApprovedByUserId,
        resultUpdatedAt: previous?.resultUpdatedAt
        ,
        tableNumber: previous?.tableNumber ?? null,
        tableOrder: previous?.tableOrder ?? null
      };
    });
  });
  return [...kept, ...generated];
}

function hasCompletedShotouts(
  teams: ServerTeam[],
  matches: ServerMatch[],
  settings: ServerTournamentSettings
): boolean {
  const required = requiredShotoutGroups(teams, matches, settings);
  return required.every((group) => {
    const completed = new Set(matches
      .filter((match) =>
        match.stage === "shotout"
        && match.groupId === group.groupId
        && match.status === "completed"
        && match.homeTeamId
        && !match.awayTeamId
        && match.homeScore !== null
      )
      .map((match) => match.homeTeamId as string));
    return group.teamIds.every((teamId) => completed.has(teamId));
  });
}

function individualShotoutScores(matches: ServerMatch[], teamIds: Set<string>): Map<string, number> | null {
  const scores = new Map<string, number>();
  for (const match of matches) {
    if (
      match.stage === "shotout"
      && match.status === "completed"
      && match.homeTeamId
      && !match.awayTeamId
      && teamIds.has(match.homeTeamId)
      && match.homeScore !== null
    ) {
      scores.set(match.homeTeamId, match.homeScore);
    }
  }
  return [...teamIds].every((teamId) => scores.has(teamId)) ? scores : null;
}

function orderedStandings(
  teams: ServerTeam[],
  matches: ServerMatch[],
  settings: ServerTournamentSettings
): Standing[] {
  const grouped = new Map<string, Standing[]>();
  for (const row of baseStandings(teams, matches)) {
    const rows = grouped.get(row.groupId) ?? [];
    rows.push(row);
    grouped.set(row.groupId, rows);
  }

  return [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "it"))
    .flatMap(([, rows]) => {
      const seeded = [...rows].sort((left, right) =>
        right.points - left.points
        || (settings.qualificationScores[right.teamId] ?? 0) - (settings.qualificationScores[left.teamId] ?? 0)
        || compareStandingsByFallback(left, right)
      );
      const ordered: Standing[] = [];
      for (let index = 0; index < seeded.length;) {
        const points = seeded[index].points;
        const qualificationScore = settings.qualificationScores[seeded[index].teamId] ?? 0;
        const tied: Standing[] = [];
        while (
          index < seeded.length
          && seeded[index].points === points
          && (settings.qualificationScores[seeded[index].teamId] ?? 0) === qualificationScore
        ) {
          tied.push(seeded[index]);
          index += 1;
        }
        if (tied.length >= 2) {
          const scores = individualShotoutScores(matches, new Set(tied.map((row) => row.teamId)));
          if (scores) {
            tied.sort((left, right) =>
              (scores.get(right.teamId) ?? 0) - (scores.get(left.teamId) ?? 0)
              || compareStandingsByFallback(left, right)
            );
          }
        }
        ordered.push(...tied);
      }
      return ordered;
    });
}

function hydrateQualifiedKnockout(
  matches: ServerMatch[],
  teams: ServerTeam[],
  settings: ServerTournamentSettings
): ServerMatch[] {
  if (
    settings.format !== "groups"
    || !hasCompletedGroupStage(matches, settings)
    || !hasCompletedShotouts(teams, matches, settings)
  ) {
    return matches;
  }

  const teamLookup = new Map(teams.map((team) => [team.id, team]));
  const seeds = new Map<string, ServerTeam>();
  const grouped = new Map<string, Standing[]>();
  for (const row of orderedStandings(teams, matches, settings)) {
    const rows = grouped.get(row.groupId) ?? [];
    rows.push(row);
    grouped.set(row.groupId, rows);
  }
  for (const [groupId, rows] of grouped) {
    rows.slice(0, 2).forEach((row, index) => {
      const qualified = teamLookup.get(row.teamId);
      if (qualified) seeds.set(`${index + 1} posto ${groupId}`, qualified);
    });
  }

  const knockout = matches.filter((match) => match.stage === "knockout");
  if (knockout.length === 0) return matches;
  const firstRound = Math.min(...knockout.map((match) => match.roundOrder));

  const updates = new Map(matches.map((match) => [match.id, { ...match }]));
  const firstRoundSeries = new Map<string, ServerMatch[]>();

  for (const match of [...updates.values()].filter((item) =>
    item.stage === "knockout" && item.roundOrder === firstRound
  )) {
    const key = `${match.roundOrder}-${match.pairOrder}`;
    const series = firstRoundSeries.get(key) ?? [];
    series.push(match);
    firstRoundSeries.set(key, series);
  }

  for (const series of firstRoundSeries.values()) {
    const orderedSeries = [...series].sort((left, right) => left.leg - right.leg);
    const reference = orderedSeries[0];
    const home = reference.homeSeedLabel
      ? seeds.get(reference.homeSeedLabel) ?? null
      : reference.homeTeamId
        ? { id: reference.homeTeamId, name: reference.homeTeamName, groupId: null }
        : null;
    const away = reference.awaySeedLabel
      ? seeds.get(reference.awaySeedLabel) ?? null
      : reference.awayTeamId
        ? { id: reference.awayTeamId, name: reference.awayTeamName, groupId: null }
        : null;
    const participantsChanged =
      reference.homeTeamId !== (home?.id ?? null)
      || reference.awayTeamId !== (away?.id ?? null);
    const isBye = Boolean(home) !== Boolean(away);
    const byeWinner = isBye ? home?.id ?? away?.id ?? null : null;

    for (const match of orderedSeries) {
      if (match.leg === 1) {
        match.homeTeamId = home?.id ?? null;
        match.awayTeamId = away?.id ?? null;
        match.homeTeamName = home?.name ?? match.homeSeedLabel ?? "Da definire";
        match.awayTeamName = away?.name ?? match.awaySeedLabel ?? "Da definire";
      } else {
        match.homeTeamId = away?.id ?? null;
        match.awayTeamId = home?.id ?? null;
        match.homeTeamName = away?.name ?? match.homeSeedLabel ?? "Da definire";
        match.awayTeamName = home?.name ?? match.awaySeedLabel ?? "Da definire";
      }

      if (match.status === "completed" && !participantsChanged) continue;

      match.homeScore = null;
      match.awayScore = null;
      match.completedAt = null;
      match.winnerTeamId = byeWinner;
      match.status = isBye ? "bye" : "scheduled";
    }
  }

  return resolveServerKnockoutAdvancement([...updates.values()]);
}

export function applyOfficialResultState(input: {
  settings: ServerTournamentSettings;
  matches: ServerMatch[];
  teams: ServerTeam[];
  matchId: string;
  result: OfficialResultValue;
  actor: ResultActor;
  source: OfficialResultSource;
  proposal?: PendingResultProposal | null;
  completedAt: string;
  correctionReason?: string | null;
}): ApplyOfficialResultOutput {
  const target = input.matches.find((match) => match.id === input.matchId);
  if (!target) throw new Error("match/not-found");
  const settings: ServerTournamentSettings = {
    ...input.settings,
    tableCount: Number.isInteger(input.settings.tableCount) && input.settings.tableCount > 0
      ? input.settings.tableCount
      : 1,
    tournamentStartedAt: input.settings.tournamentStartedAt ?? null,
    activeMatchIdsByTable: input.settings.activeMatchIdsByTable ?? {},
    qualificationScores: input.settings.qualificationScores ?? {}
  };
  if (
    target.status !== "completed"
    && (
      !settings.tournamentStartedAt
      || !isServerMatchLive(target.id, settings.activeMatchIdsByTable)
    )
  ) {
    throw new Error("match/not-live");
  }

  const official = buildOfficialMatchState({
    match: target,
    result: input.result,
    source: input.source,
    actor: input.actor,
    proposal: input.proposal,
    completedAt: input.completedAt
  });

  let matches = input.matches.map((match) => match.id === input.matchId ? official : { ...match });
  matches = resolveServerKnockoutAdvancement(matches);

  let competitionPatch: Record<string, unknown> | null = null;
  if (settings.format === "groups") {
    matches = synchronizeShotouts(matches, input.teams, settings);
    matches = hydrateQualifiedKnockout(matches, input.teams, settings);
    if (!settings.finalStageGenerated) {
      competitionPatch = {
        competitionStage: matches.some((match) => match.stage === "shotout") ? "shotout" : "groups",
        visibleKnockoutRound: null,
        finalStageGenerated: false
      };
    }
  }
  const effectiveSettings = {
    ...settings,
    ...(competitionPatch ?? {})
  } as ServerTournamentSettings;
  competitionPatch = {
    ...(competitionPatch ?? {}),
    activeMatchIdsByTable: selectServerActiveMatchesByTable(
      matches,
      effectiveSettings,
      settings.activeMatchIdsByTable
    )
  };

  const isDirectSave = input.source === "admin" || input.source === "marker";
  const proposalPatch = input.proposal?.status === "pending"
    ? isDirectSave
      ? {
          status: "superseded",
          resolvedAt: input.completedAt,
          resolvedByUserId: input.actor.userId
        }
      : {
          status: "approved",
          resolvedAt: input.completedAt,
          resolvedByUserId: input.actor.userId,
          officialResultVersion: official.resultVersion
        }
    : null;

  return {
    matches,
    competitionPatch,
    proposalPatch,
    historyEntry: target.status === "completed"
      ? buildResultHistoryEntry({
          previousMatch: target,
          nextMatch: official,
          actor: input.actor,
          source: input.source,
          changedAt: input.completedAt,
          reason: input.correctionReason
        })
      : null
  };
}
