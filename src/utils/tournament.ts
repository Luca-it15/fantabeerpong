import type {
  GroupStanding,
  KnockoutGenerationResult,
  Match,
  MatchMode,
  MatchStage,
  QualifiedTeamSeed,
  ShotoutGroup,
  Team,
  TournamentSettings
} from "../types/domain";
import {
  applyGroupDrawAssignments,
  assignTeamToRandomGroup,
  generateGroupAssignments,
  getDefaultSettings,
  getGroupCapacityMap,
  getGroupDrawStatus,
  getGroupLabel,
  getGroupLabels,
  isManualGroupDrawComplete,
  sanitizeGroupDrawAssignments
} from "../domain/tournament/groups";
import { assignMatchesToTables } from "../domain/tournament/tables";

export {
  applyGroupDrawAssignments,
  assignTeamToRandomGroup,
  generateGroupAssignments,
  getDefaultSettings,
  getGroupCapacityMap,
  getGroupDrawStatus,
  getGroupLabel,
  getGroupLabels,
  isManualGroupDrawComplete,
  sanitizeGroupDrawAssignments
} from "../domain/tournament/groups";

const stageLabels = new Map<number, string>([
  [2, "Finale"],
  [4, "Semifinali"],
  [8, "Quarti di finale"],
  [16, "Ottavi di finale"],
  [32, "Sedicesimi di finale"]
]);

const matchStageOrder: Record<MatchStage, number> = {
  group: 0,
  shotout: 1,
  knockout: 2
};

type KnockoutSlot = {
  team: Team | null;
  seedLabel: string | null;
};

type ResetMatchCore = Pick<
  Match,
  | "id"
  | "stage"
  | "stageLabel"
  | "roundOrder"
  | "pairOrder"
  | "leg"
  | "groupId"
  | "homeTeamId"
  | "awayTeamId"
  | "homeTeamName"
  | "awayTeamName"
  | "nextMatchId"
  | "nextSlot"
  | "homeSeedLabel"
  | "awaySeedLabel"
  | "tableNumber"
  | "tableOrder"
>;

type MiniStanding = {
  wins: number;
  scored: number;
  conceded: number;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }

  return copy;
}

function buildRoundRobinPairings(teams: Team[]): Array<Array<[Team | null, Team | null]>> {
  const pool = [...teams];

  if (pool.length % 2 !== 0) {
    pool.push(null as unknown as Team);
  }

  const rounds: Array<Array<[Team | null, Team | null]>> = [];
  const rotation = [...pool];
  const roundsCount = rotation.length - 1;

  for (let roundIndex = 0; roundIndex < roundsCount; roundIndex += 1) {
    const round: Array<[Team | null, Team | null]> = [];

    for (let pairIndex = 0; pairIndex < rotation.length / 2; pairIndex += 1) {
      const home = rotation[pairIndex];
      const away = rotation[rotation.length - 1 - pairIndex];
      round.push(roundIndex % 2 === 0 ? [home, away] : [away, home]);
    }

    rounds.push(round);
    rotation.splice(1, 0, rotation.pop() as Team);
  }

  return rounds;
}

function createMatchId(prefix: string, order: number, pairOrder: number, leg: number): string {
  return `${prefix}-${order}-${pairOrder}-${leg}`;
}

function createShotoutMatchId(groupId: string, pairOrder: number): string {
  const slug = groupId.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "group";
  return `shotout-${slug}-${pairOrder}-1`;
}

function getStageLabel(size: number): string {
  return stageLabels.get(size) ?? `Turno da ${size}`;
}

function compareTeamsByFallback(left: Pick<GroupStanding, "teamName">, right: Pick<GroupStanding, "teamName">) {
  return left.teamName.localeCompare(right.teamName, "it");
}

function createMiniStanding(): MiniStanding {
  return { wins: 0, scored: 0, conceded: 0 };
}

function accumulateMiniStandings(matches: Match[], teamIds: Set<string>): Map<string, MiniStanding> {
  const standings = new Map<string, MiniStanding>();
  teamIds.forEach((teamId) => standings.set(teamId, createMiniStanding()));

  matches.forEach((match) => {
    if (!match.homeTeamId || !match.awayTeamId) {
      return;
    }

    if (!teamIds.has(match.homeTeamId) || !teamIds.has(match.awayTeamId)) {
      return;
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

      if (match.winnerTeamId === match.homeTeamId) {
        home.wins += 1;
      }

      if (match.winnerTeamId === match.awayTeamId) {
        away.wins += 1;
      }
    }

    standings.set(match.homeTeamId, home);
    standings.set(match.awayTeamId, away);
  });

  return standings;
}

function getCompletedIndividualShotoutScores(matches: Match[], teamIds: Set<string>): Map<string, number> | null {
  const scores = new Map<string, number>();

  matches.forEach((match) => {
    if (
      match.stage !== "shotout" ||
      match.status !== "completed" ||
      !match.homeTeamId ||
      match.awayTeamId ||
      !teamIds.has(match.homeTeamId) ||
      match.homeScore === null
    ) {
      return;
    }

    scores.set(match.homeTeamId, match.homeScore);
  });

  return teamIds.size > 0 && [...teamIds].every((teamId) => scores.has(teamId)) ? scores : null;
}

function getSeriesWinner(series: Match[]): string | null {
  if (series.some((match) => match.status !== "completed")) {
    return null;
  }

  const winCounter = new Map<string, number>();
  const scoreCounter = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) {
      return null;
    }

    winCounter.set(match.winnerTeamId, (winCounter.get(match.winnerTeamId) ?? 0) + 1);
    scoreCounter.set(match.homeTeamId, (scoreCounter.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scoreCounter.set(match.awayTeamId, (scoreCounter.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));

    if (match.leg === 2) {
      secondLegWinner = match.winnerTeamId;
    }
  }

  const [firstTeam, secondTeam] = [...scoreCounter.keys()];

  if (!firstTeam || !secondTeam) {
    return null;
  }

  const firstWins = winCounter.get(firstTeam) ?? 0;
  const secondWins = winCounter.get(secondTeam) ?? 0;

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? firstTeam : secondTeam;
  }

  const firstScore = scoreCounter.get(firstTeam) ?? 0;
  const secondScore = scoreCounter.get(secondTeam) ?? 0;

  if (firstScore !== secondScore) {
    return firstScore > secondScore ? firstTeam : secondTeam;
  }

  return secondLegWinner;
}

function nextPowerOfTwo(value: number): number {
  let power = 1;

  while (power < value) {
    power *= 2;
  }

  return power;
}

function createKnockoutSkeleton(slotsInput: KnockoutSlot[], mode: MatchMode): Match[] {
  const bracketSize = nextPowerOfTwo(Math.max(slotsInput.length, 2));
  const slots = [...slotsInput];

  while (slots.length < bracketSize) {
    slots.push({ team: null, seedLabel: null });
  }

  const matches: Match[] = [];
  let roundSlots = slots;
  let roundOrder = 1;

  while (roundSlots.length > 1) {
    const stageSize = roundSlots.length;
    const nextRoundSlots: KnockoutSlot[] = new Array(stageSize / 2).fill(null).map(() => ({ team: null, seedLabel: null }));

    for (let pairIndex = 0; pairIndex < stageSize / 2; pairIndex += 1) {
      const homeSlot = roundSlots[pairIndex * 2];
      const awaySlot = roundSlots[pairIndex * 2 + 1];
      const home = homeSlot.team;
      const away = awaySlot.team;
      const homeSeedLabel = homeSlot.seedLabel;
      const awaySeedLabel = awaySlot.seedLabel;
      const baseId = `ko-${roundOrder}-${pairIndex + 1}`;
      const nextIndex = Math.floor(pairIndex / 2) + 1;
      const nextMatchId = stageSize > 2 ? `ko-${roundOrder + 1}-${nextIndex}-1` : null;
      const nextSlot = stageSize > 2 ? (pairIndex % 2 === 0 ? "home" : "away") : null;
      const label = getStageLabel(stageSize);
      const hasConcreteBye = (Boolean(home) && !away && !awaySeedLabel) || (Boolean(away) && !home && !homeSeedLabel);
      const winner = hasConcreteBye ? (home ?? away) : null;
      const status = hasConcreteBye ? "bye" : "scheduled";

      matches.push({
        id: `${baseId}-1`,
        stage: "knockout",
        stageLabel: label,
        roundOrder,
        pairOrder: pairIndex + 1,
        leg: 1,
        groupId: null,
        homeTeamId: home?.id ?? null,
        awayTeamId: away?.id ?? null,
        homeTeamName: home?.name ?? homeSeedLabel ?? "Da definire",
        awayTeamName: away?.name ?? awaySeedLabel ?? "Da definire",
        homeScore: null,
        awayScore: null,
        winnerTeamId: winner?.id ?? null,
        status,
        nextMatchId,
        nextSlot,
        homeSeedLabel,
        awaySeedLabel,
        tableNumber: null,
        tableOrder: null,
        timerStartedAt: null,
        timerDurationSeconds: null
      });

      if (mode === "double" && !hasConcreteBye) {
        matches.push({
          id: `${baseId}-2`,
          stage: "knockout",
          stageLabel: label,
          roundOrder,
          pairOrder: pairIndex + 1,
          leg: 2,
          groupId: null,
          homeTeamId: away?.id ?? null,
          awayTeamId: home?.id ?? null,
          homeTeamName: away?.name ?? awaySeedLabel ?? "Da definire",
          awayTeamName: home?.name ?? homeSeedLabel ?? "Da definire",
          homeScore: null,
          awayScore: null,
          winnerTeamId: null,
          status: "scheduled",
          nextMatchId,
          nextSlot,
          homeSeedLabel: awaySeedLabel,
          awaySeedLabel: homeSeedLabel,
          tableNumber: null,
          tableOrder: null,
          timerStartedAt: null,
          timerDurationSeconds: null
        });
      }
    }

    roundSlots = nextRoundSlots;
    roundOrder += 1;
  }

  return matches;
}

function buildGroupStageKnockoutSeedPairs(groupsCount: number): Array<[string, string]> {
  const groupLabels = getGroupLabels(groupsCount);

  if (groupsCount === 4 || groupsCount === 8) {
    const pairs: Array<[string, string]> = [];

    for (let index = 0; index < groupLabels.length; index += 2) {
      const leftGroup = groupLabels[index];
      const rightGroup = groupLabels[index + 1];

      if (!leftGroup || !rightGroup) {
        continue;
      }

      pairs.push([
        `1 posto ${leftGroup}`,
        `2 posto ${rightGroup}`
      ]);
    }

    for (let index = 0; index < groupLabels.length; index += 2) {
      const leftGroup = groupLabels[index];
      const rightGroup = groupLabels[index + 1];

      if (!leftGroup || !rightGroup) {
        continue;
      }

      pairs.push([
        `1 posto ${rightGroup}`,
        `2 posto ${leftGroup}`
      ]);
    }

    return pairs;
  }

  const pairs: Array<[string, string]> = [];

  for (let index = 0; index < groupLabels.length; index += 2) {
    const leftGroup = groupLabels[index];
    const rightGroup = groupLabels[index + 1];

    if (!leftGroup || !rightGroup) {
      continue;
    }

    pairs.push([`1 posto ${leftGroup}`, `2 posto ${rightGroup}`]);
    pairs.push([`1 posto ${rightGroup}`, `2 posto ${leftGroup}`]);
  }

  return pairs;
}

function isPowerOfTwo(value: number): boolean {
  return value > 0 && (value & (value - 1)) === 0;
}

function generateBracketSlots(teamsCount: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < teamsCount) {
    const nextSeeds: number[] = [];
    const sum = seeds.length * 2 + 1;
    for (const seed of seeds) {
      nextSeeds.push(seed);
      nextSeeds.push(sum - seed);
    }
    seeds = nextSeeds;
  }
  return seeds;
}

function createPlaceholderTeam(id: string, name: string): Team {
  return {
    id,
    name,
    playerIds: [],
    playerSummaries: [],
    groupId: null
  };
}

export function generateGroupStageMatches(teams: Team[], groupsCount: number, mode: MatchMode): Match[] {
  const assignedTeams = teams.every((team) => team.groupId) ? teams : generateGroupAssignments(teams, groupsCount);
  const matches: Match[] = [];
  const groupedTeams = new Map<string, Team[]>();

  for (const team of assignedTeams) {
    const key = team.groupId ?? "Girone A";
    const bucket = groupedTeams.get(key) ?? [];
    bucket.push(team);
    groupedTeams.set(key, bucket);
  }

  let roundOrder = 1;

  for (const [groupId, groupTeams] of [...groupedTeams.entries()].sort()) {
    const rounds = buildRoundRobinPairings(groupTeams);

    rounds.forEach((round, roundIndex) => {
      round.forEach(([home, away], pairIndex) => {
        if (!home || !away) {
          return;
        }

        matches.push({
          id: createMatchId("group", roundOrder, pairIndex + 1, 1),
          stage: "group",
          stageLabel: groupId,
          roundOrder,
          pairOrder: pairIndex + 1,
          leg: 1,
          groupId,
          homeTeamId: home.id,
          awayTeamId: away.id,
          homeTeamName: home.name,
          awayTeamName: away.name,
          homeScore: null,
          awayScore: null,
          winnerTeamId: null,
          status: "scheduled",
          nextMatchId: null,
          nextSlot: null,
          homeSeedLabel: null,
          awaySeedLabel: null,
          tableNumber: null,
          tableOrder: null,
          timerStartedAt: null,
          timerDurationSeconds: null
        });

        if (mode === "double") {
          matches.push({
            id: createMatchId("group", roundOrder, pairIndex + 1, 2),
            stage: "group",
            stageLabel: groupId,
            roundOrder,
            pairOrder: pairIndex + 1,
            leg: 2,
            groupId,
            homeTeamId: away.id,
            awayTeamId: home.id,
            homeTeamName: away.name,
            awayTeamName: home.name,
            homeScore: null,
            awayScore: null,
            winnerTeamId: null,
            status: "scheduled",
            nextMatchId: null,
            nextSlot: null,
            homeSeedLabel: null,
            awaySeedLabel: null,
            tableNumber: null,
            tableOrder: null,
            timerStartedAt: null,
            timerDurationSeconds: null
          });
        }
      });

      roundOrder += 1;

      if (roundIndex === rounds.length - 1 && mode === "double") {
        roundOrder += 1;
      }
    });
  }

  return matches;
}

export function generateGroupStageKnockoutMatches(groupsCount: number, mode: MatchMode): Match[] {
  const slotsInput: KnockoutSlot[] = buildGroupStageKnockoutSeedPairs(groupsCount).flatMap(([homeSeedLabel, awaySeedLabel]) => ([
    {
      team: null,
      seedLabel: homeSeedLabel
    },
    {
      team: null,
      seedLabel: awaySeedLabel
    }
  ]));

  return createKnockoutSkeleton(slotsInput, mode);
}

export function generateKnockoutMatches(teams: Team[], mode: MatchMode): KnockoutGenerationResult {
  const shuffledTeams = shuffle(teams);
  const bracketSize = nextPowerOfTwo(shuffledTeams.length);
  const slotOrder = generateBracketSlots(bracketSize);

  const slotsInput: KnockoutSlot[] = slotOrder.map((seed) => {
    return {
      team: seed <= shuffledTeams.length ? shuffledTeams[seed - 1] : null,
      seedLabel: null
    };
  });

  return {
    matches: createKnockoutSkeleton(slotsInput, mode)
  };
}

function resetMatchResult(match: ResetMatchCore): Match {
  const hasConcreteBye =
    (Boolean(match.homeTeamId) && !match.awayTeamId && !match.awaySeedLabel) ||
    (Boolean(match.awayTeamId) && !match.homeTeamId && !match.homeSeedLabel);
  const winnerTeamId = hasConcreteBye ? match.homeTeamId ?? match.awayTeamId : null;

  return {
    ...match,
    homeScore: null,
    awayScore: null,
    winnerTeamId,
    status: hasConcreteBye ? "bye" : "scheduled",
    timerStartedAt: null,
    timerDurationSeconds: match.stage === "shotout" ? 60 : null,
    completedAt: null
  };
}

function resetGroupStageMatches(matches: Match[]): Match[] {
  return matches
    .filter((match) => match.stage === "group")
    .map((match) =>
      resetMatchResult({
        id: match.id,
        stage: match.stage,
        stageLabel: match.stageLabel,
        roundOrder: match.roundOrder,
        pairOrder: match.pairOrder,
        leg: match.leg,
        groupId: match.groupId,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeTeamName: match.homeTeamName,
        awayTeamName: match.awayTeamName,
        nextMatchId: match.nextMatchId,
        nextSlot: match.nextSlot,
        homeSeedLabel: match.homeSeedLabel ?? null,
        awaySeedLabel: match.awaySeedLabel ?? null,
        tableNumber: match.tableNumber,
        tableOrder: match.tableOrder
      })
    );
}

function resetKnockoutFromCurrentBracket(matches: Match[], mode: MatchMode): Match[] {
  const knockoutMatches = matches.filter((match) => match.stage === "knockout");

  if (knockoutMatches.length === 0) {
    return [];
  }

  const firstRoundOrder = Math.min(...knockoutMatches.map((match) => match.roundOrder));
  const firstRoundMatches = knockoutMatches
    .filter((match) => match.roundOrder === firstRoundOrder && match.leg === 1)
    .sort((left, right) => left.pairOrder - right.pairOrder);

  const slotsInput: KnockoutSlot[] = [];

  firstRoundMatches.forEach((match) => {
    slotsInput.push({
      team: match.homeTeamId ? createPlaceholderTeam(match.homeTeamId, match.homeTeamName) : null,
      seedLabel: null
    });
    slotsInput.push({
      team: match.awayTeamId ? createPlaceholderTeam(match.awayTeamId, match.awayTeamName) : null,
      seedLabel: null
    });
  });

  return resolveKnockoutAdvancement(createKnockoutSkeleton(slotsInput, mode));
}

export function resetCompetitionMatches(matches: Match[], settings: TournamentSettings): Match[] {
  let resetMatches: Match[];

  if (settings.format === "groups") {
    const groupMatches = resetGroupStageMatches(matches);
    const knockoutMatches = generateGroupStageKnockoutMatches(settings.groupsCount, settings.matchMode);
    resetMatches = [...groupMatches, ...knockoutMatches];
  } else {
    resetMatches = resetKnockoutFromCurrentBracket(matches, settings.matchMode);
  }

  const previousAssignments = new Map(matches.map((match) => [
    match.id,
    { tableNumber: match.tableNumber, tableOrder: match.tableOrder }
  ]));
  const withPreviousAssignments = resetMatches.map((match) => ({
    ...match,
    ...(previousAssignments.get(match.id) ?? {})
  }));

  return assignMatchesToTables(withPreviousAssignments, settings.tableCount, {
    preserveAssigned: true
  });
}

function buildBaseGroupStandings(teams: Team[], matches: Match[]): GroupStanding[] {
  const standings = new Map<string, GroupStanding>();
  const teamLookup = new Map(teams.map((team) => [team.id, team]));

  matches
    .filter((match) => match.stage === "group" && match.homeTeamId && match.awayTeamId)
    .forEach((match) => {
      const groupId = match.groupId ?? match.stageLabel;
      const homeTeam = teamLookup.get(match.homeTeamId as string);
      const awayTeam = teamLookup.get(match.awayTeamId as string);
      const homeName = homeTeam?.name ?? match.homeTeamName;
      const awayName = awayTeam?.name ?? match.awayTeamName;

      if (!standings.has(match.homeTeamId as string)) {
        standings.set(match.homeTeamId as string, {
          teamId: match.homeTeamId as string,
          teamName: homeName,
          groupId,
          wins: 0,
          losses: 0,
          points: 0,
          matchesPlayed: 0,
          scored: 0,
          conceded: 0,
          difference: 0,
          qualificationScore: 0,
          tieBreakLabel: null
        });
      }

      if (!standings.has(match.awayTeamId as string)) {
        standings.set(match.awayTeamId as string, {
          teamId: match.awayTeamId as string,
          teamName: awayName,
          groupId,
          wins: 0,
          losses: 0,
          points: 0,
          matchesPlayed: 0,
          scored: 0,
          conceded: 0,
          difference: 0,
          qualificationScore: 0,
          tieBreakLabel: null
        });
      }

      if (match.status !== "completed") {
        return;
      }

      const home = standings.get(match.homeTeamId as string);
      const away = standings.get(match.awayTeamId as string);

      if (!home || !away) {
        return;
      }

      const homeScore = match.homeScore ?? 0;
      const awayScore = match.awayScore ?? 0;

      home.matchesPlayed += 1;
      away.matchesPlayed += 1;
      home.scored += homeScore;
      home.conceded += awayScore;
      away.scored += awayScore;
      away.conceded += homeScore;

      if (match.winnerTeamId === home.teamId) {
        home.wins += 1;
        away.losses += 1;
        home.points += 3;
      }

      if (match.winnerTeamId === away.teamId) {
        away.wins += 1;
        home.losses += 1;
        away.points += 3;
      }
    });

  return [...standings.values()].map((standing) => ({
    ...standing,
    difference: standing.scored - standing.conceded,
    tieBreakLabel: null
  }));
}

function sortSingleGroupRows(
  rows: GroupStanding[],
  matches: Match[],
  qualificationScores: Record<string, number>
): GroupStanding[] {
  const groupId = rows[0]?.groupId ?? "";
  const groupMatches = matches.filter((match) => match.stage === "group" && match.groupId === groupId);
  const shotoutMatches = matches.filter((match) => match.stage === "shotout" && match.groupId === groupId);
  const seeded = [...rows].sort((left, right) => {
    if (right.points !== left.points) {
      return right.points - left.points;
    }
    const qualificationDifference =
      (qualificationScores[right.teamId] ?? 0) - (qualificationScores[left.teamId] ?? 0);
    if (qualificationDifference !== 0) {
      return qualificationDifference;
    }

    return compareTeamsByFallback(left, right);
  });
  const ordered: GroupStanding[] = [];

  for (let index = 0; index < seeded.length; ) {
    const currentPoints = seeded[index].points;
    const currentQualificationScore = qualificationScores[seeded[index].teamId] ?? 0;
    const tieBlock: GroupStanding[] = [];

    while (
      index < seeded.length
      && seeded[index].points === currentPoints
      && (qualificationScores[seeded[index].teamId] ?? 0) === currentQualificationScore
    ) {
      tieBlock.push(seeded[index]);
      index += 1;
    }

    if (tieBlock.length === 1) {
      ordered.push(tieBlock[0]);
      continue;
    }

    if (tieBlock.length >= 2) {
      const teamIds = new Set(tieBlock.map((row) => row.teamId));
      const individualScores = getCompletedIndividualShotoutScores(shotoutMatches, teamIds);

      if (individualScores) {
        ordered.push(...[...tieBlock].sort((left, right) => {
          const leftScore = individualScores.get(left.teamId) ?? 0;
          const rightScore = individualScores.get(right.teamId) ?? 0;
          if (rightScore !== leftScore) {
            return rightScore - leftScore;
          }
          return compareTeamsByFallback(left, right);
        }).map((row) => ({ ...row, tieBreakLabel: "Shotout" })));
      } else {
        ordered.push(...[...tieBlock].sort(compareTeamsByFallback).map((row) => ({ ...row, tieBreakLabel: "Shotout in attesa" })));
      }
      continue;
    }

    ordered.push(...[...tieBlock].sort(compareTeamsByFallback));
  }

  return ordered;
}

function createShotoutMatches(groups: ShotoutGroup[], teams: Team[]): Match[] {
  const teamLookup = new Map(teams.map((team) => [team.id, team]));
  let attemptOrder = 0;

  return groups.flatMap((group, groupIndex) => {
    const orderedTeams = group.teamIds.map((teamId) => teamLookup.get(teamId)).filter((team): team is Team => Boolean(team));
    if (orderedTeams.length < 2) {
      return [];
    }

    const stageLabel = `Shoutout tra ${orderedTeams.map((team) => team.name).join(", ").replace(/, ([^,]*)$/, " e $1")}`;

    return orderedTeams.map((home, pairIndex) => {
      attemptOrder += 1;
      return {
      id: createShotoutMatchId(group.groupId, attemptOrder),
      stage: "shotout" as const,
      stageLabel,
      roundOrder: groupIndex + 1,
      pairOrder: pairIndex + 1,
      leg: 1,
      groupId: group.groupId,
      homeTeamId: home.id,
      awayTeamId: null,
      homeTeamName: home.name,
      awayTeamName: "",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled" as const,
      nextMatchId: null,
      nextSlot: null,
      homeSeedLabel: null,
      awaySeedLabel: null,
      tableNumber: null,
      tableOrder: null,
      timerStartedAt: null,
      timerDurationSeconds: 60,
      completedAt: null
    };
    });
  });
}

export function getMatchStageSortOrder(stage: MatchStage): number {
  return matchStageOrder[stage] ?? 99;
}

export function getRequiredShotoutGroups(teams: Team[], matches: Match[], settings: TournamentSettings): ShotoutGroup[] {
  if (settings.format !== "groups" || !hasCompletedGroupStage(matches, settings)) {
    return [];
  }

  const grouped = new Map<string, GroupStanding[]>();
  buildBaseGroupStandings(teams, matches).forEach((standing) => {
    const bucket = grouped.get(standing.groupId) ?? [];
    bucket.push(standing);
    grouped.set(standing.groupId, bucket);
  });

  return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right, "it")).flatMap(([groupId, rows]) => {
    const ordered = [...rows].sort((left, right) => {
      if (right.points !== left.points) {
        return right.points - left.points;
      }
      const qualificationDifference =
        (settings.qualificationScores[right.teamId] ?? 0) - (settings.qualificationScores[left.teamId] ?? 0);
      if (qualificationDifference !== 0) {
        return qualificationDifference;
      }
      return compareTeamsByFallback(left, right);
    });
    const groups: ShotoutGroup[] = [];

    for (let index = 0; index < ordered.length; ) {
      const tieStartIndex = index;
      const currentPoints = ordered[index].points;
      const currentQualificationScore = settings.qualificationScores[ordered[index].teamId] ?? 0;
      const tieBlock: GroupStanding[] = [];
      while (
        index < ordered.length
        && ordered[index].points === currentPoints
        && (settings.qualificationScores[ordered[index].teamId] ?? 0) === currentQualificationScore
      ) {
        tieBlock.push(ordered[index]);
        index += 1;
      }
      if (tieBlock.length >= 2 && tieStartIndex < 16) {
        groups.push({ groupId, stageLabel: `Shotout ${groupId}`, teamIds: tieBlock.map((row) => row.teamId) });
      }
    }

    return groups;
  });
}

export function synchronizeShotoutMatches(matches: Match[], teams: Team[], settings: TournamentSettings): Match[] {
  const keptMatches = matches.filter((match) => match.stage !== "shotout");
  const requiredGroups = getRequiredShotoutGroups(teams, matches, settings);
  if (requiredGroups.length === 0) {
    return keptMatches;
  }

  const existingShotouts = new Map(matches.filter((match) => match.stage === "shotout").map((match) => [match.id, match]));
  const generatedShotouts = createShotoutMatches(requiredGroups, teams).map((match) => {
    const existing = existingShotouts.get(match.id);
    return existing ? {
      ...match,
      homeScore: existing.homeScore,
      awayScore: existing.awayScore,
      winnerTeamId: existing.winnerTeamId,
      status: existing.status,
      tableNumber: existing.tableNumber,
      tableOrder: existing.tableOrder,
      timerStartedAt: existing.timerStartedAt ?? null,
      timerDurationSeconds: existing.timerDurationSeconds ?? 60,
      createdAt: existing.createdAt,
      completedAt: existing.completedAt ?? null
    } : match;
  });

  return [...keptMatches, ...generatedShotouts];
}

export function hasCompletedShotoutPhase(teams: Team[], matches: Match[], settings: TournamentSettings): boolean {
  const requiredGroups = getRequiredShotoutGroups(teams, matches, settings);
  if (requiredGroups.length === 0) {
    return true;
  }

  return requiredGroups.every((group) => {
    const stageMatches = matches.filter((match) => match.stage === "shotout" && match.groupId === group.groupId);
    const completedTeamIds = new Set(
      stageMatches
        .filter((match) => match.status === "completed" && match.homeTeamId && !match.awayTeamId && match.homeScore !== null)
        .map((match) => match.homeTeamId as string)
    );
    return group.teamIds.every((teamId) => completedTeamIds.has(teamId));
  });
}

export function computeGroupStandings(
  teams: Team[],
  matches: Match[],
  qualificationScores: Record<string, number> = {}
): GroupStanding[] {
  const grouped = new Map<string, GroupStanding[]>();
  buildBaseGroupStandings(teams, matches).forEach((standing) => {
    const bucket = grouped.get(standing.groupId) ?? [];
    bucket.push(standing);
    grouped.set(standing.groupId, bucket);
  });

  return [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "it"))
    .flatMap(([, rows]) => sortSingleGroupRows(
      rows.map((row) => ({
        ...row,
        qualificationScore: qualificationScores[row.teamId] ?? 0
      })),
      matches,
      qualificationScores
    ));
}

export function getQualifiedTeams(teams: Team[], matches: Match[], settings: TournamentSettings): Team[] {
  return getQualifiedTeamSeeds(teams, matches, settings).map((entry) => entry.team);
}

export function getQualifiedTeamSeeds(teams: Team[], matches: Match[], settings: TournamentSettings): QualifiedTeamSeed[] {
  const standings = computeGroupStandings(teams, matches, settings.qualificationScores);
  const grouped = new Map<string, GroupStanding[]>();
  standings.forEach((standing) => {
    const bucket = grouped.get(standing.groupId) ?? [];
    bucket.push(standing);
    grouped.set(standing.groupId, bucket);
  });

  return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right, "it")).flatMap(([groupId, rows]) => rows.slice(0, 2).map((row, index) => ({
    seedLabel: `${index + 1} posto ${groupId}`,
    team: teams.find((team) => team.id === row.teamId)
  }))).filter((entry): entry is QualifiedTeamSeed => Boolean(entry.team));
}

export function applyQualifiedTeamSeedsToKnockout(matches: Match[], qualifiedSeeds: QualifiedTeamSeed[]): Match[] {
  const seedMap = new Map(qualifiedSeeds.map((entry) => [entry.seedLabel, entry.team]));
  const updates = new Map(matches.map((match) => [match.id, { ...match }]));
  const knockoutMatches = [...updates.values()].filter((match) => match.stage === "knockout");

  if (knockoutMatches.length === 0) {
    return [...updates.values()];
  }

  const firstRoundOrder = Math.min(...knockoutMatches.map((match) => match.roundOrder));
  const firstRoundSeries = new Map<string, Match[]>();

  knockoutMatches
    .filter((match) => match.roundOrder === firstRoundOrder)
    .forEach((match) => {
      const key = `${match.roundOrder}-${match.pairOrder}`;
      const bucket = firstRoundSeries.get(key) ?? [];
      bucket.push(match);
      firstRoundSeries.set(key, bucket);
    });

  for (const series of firstRoundSeries.values()) {
    const reference = series.sort((left, right) => left.leg - right.leg)[0];
    const homeTeam = reference.homeSeedLabel
      ? seedMap.get(reference.homeSeedLabel) ?? null
      : reference.homeTeamId
        ? createPlaceholderTeam(reference.homeTeamId, reference.homeTeamName)
        : null;
    const awayTeam = reference.awaySeedLabel
      ? seedMap.get(reference.awaySeedLabel) ?? null
      : reference.awayTeamId
        ? createPlaceholderTeam(reference.awayTeamId, reference.awayTeamName)
        : null;
    const hasHome = Boolean(homeTeam);
    const hasAway = Boolean(awayTeam);
    const isBye = hasHome !== hasAway;
    const winnerTeamId = isBye ? homeTeam?.id ?? awayTeam?.id ?? null : null;

    for (const match of series) {
      if (match.leg === 1) {
        match.homeTeamId = homeTeam?.id ?? null;
        match.awayTeamId = awayTeam?.id ?? null;
        match.homeTeamName = homeTeam?.name ?? match.homeSeedLabel ?? "Da definire";
        match.awayTeamName = awayTeam?.name ?? match.awaySeedLabel ?? "Da definire";
      } else {
        match.homeTeamId = awayTeam?.id ?? null;
        match.awayTeamId = homeTeam?.id ?? null;
        match.homeTeamName = awayTeam?.name ?? match.homeSeedLabel ?? "Da definire";
        match.awayTeamName = homeTeam?.name ?? match.awaySeedLabel ?? "Da definire";
      }

      if (match.status === "completed") {
        continue;
      }

      match.homeScore = null;
      match.awayScore = null;
      match.completedAt = null;
      match.winnerTeamId = winnerTeamId;
      match.status = isBye ? "bye" : "scheduled";
    }
  }

  return [...updates.values()];
}

export function resolveKnockoutAdvancement(matches: Match[]): Match[] {
  const sorted = [...matches].sort((left, right) => {
    if (left.roundOrder !== right.roundOrder) {
      return left.roundOrder - right.roundOrder;
    }

    if (left.pairOrder !== right.pairOrder) {
      return left.pairOrder - right.pairOrder;
    }

    return left.leg - right.leg;
  });

  const updates = new Map<string, Match>();

  sorted.forEach((match) => updates.set(match.id, { ...match }));

  const groupedSeries = new Map<string, Match[]>();

  sorted
    .filter((match) => match.stage === "knockout")
    .forEach((match) => {
      const key = `${match.stage}-${match.roundOrder}-${match.pairOrder}`;
      const bucket = groupedSeries.get(key) ?? [];
      bucket.push(updates.get(match.id) as Match);
      groupedSeries.set(key, bucket);
    });

  for (const series of groupedSeries.values()) {
    const orderedSeries = [...series].sort((left, right) => left.leg - right.leg);
    const reference = orderedSeries[0];
    const winner = reference.status === "bye" ? reference.homeTeamId || reference.awayTeamId : getSeriesWinner(orderedSeries);

    if (!winner || !reference.nextMatchId || !reference.nextSlot) {
      continue;
    }

    const winnerName =
      reference.homeTeamId === winner ? reference.homeTeamName : reference.awayTeamId === winner ? reference.awayTeamName : "";

    for (const match of updates.values()) {
      if (match.id !== reference.nextMatchId && !match.id.startsWith(reference.nextMatchId.replace(/-1$/, ""))) {
        continue;
      }

      if (reference.nextSlot === "home") {
        match.homeTeamId = winner;
        match.homeTeamName = winnerName;
      } else {
        match.awayTeamId = winner;
        match.awayTeamName = winnerName;
      }

      if (match.status !== "completed") {
        if (match.homeTeamId && match.awayTeamId) {
          match.status = "scheduled";
          match.winnerTeamId = null;
        } else if (match.homeTeamId || match.awayTeamId) {
          match.status = "bye";
          match.winnerTeamId = match.homeTeamId || match.awayTeamId;
        }
      }
    }
  }

  return [...updates.values()];
}

export function getKnockoutRoundOrders(matches: Match[]): number[] {
  return [...new Set(matches.filter((match) => match.stage === "knockout").map((match) => match.roundOrder))].sort((left, right) => left - right);
}

export function getKnockoutRoundLabel(matches: Match[], roundOrder: number | null): string {
  if (!roundOrder) {
    return "Fase finale";
  }

  return matches.find((match) => match.stage === "knockout" && match.roundOrder === roundOrder)?.stageLabel ?? `Turno ${roundOrder}`;
}

export function isMatchResolved(match: Match): boolean {
  return match.status === "completed" || match.status === "bye";
}

export function isKnockoutRoundComplete(matches: Match[], roundOrder: number | null): boolean {
  if (!roundOrder) {
    return false;
  }

  const roundMatches = matches.filter((match) => match.stage === "knockout" && match.roundOrder === roundOrder);
  return roundMatches.length > 0 && roundMatches.every(isMatchResolved);
}
export function hasCompletedGroupStage(matches: Match[], settings: TournamentSettings): boolean {
  if (settings.format !== "groups") {
    return false;
  }

  const groupMatches = matches.filter((match) => match.stage === "group");
  return groupMatches.length > 0 && groupMatches.every((match) => match.status === "completed");
}

export function doCompetitionsOverlap(left: Pick<TournamentSettings, "competitionStartAt" | "competitionEndAt">, right: Pick<TournamentSettings, "competitionStartAt" | "competitionEndAt">): boolean {
  if (!left.competitionStartAt || !left.competitionEndAt || !right.competitionStartAt || !right.competitionEndAt) {
    return false;
  }

  return new Date(left.competitionStartAt).getTime() < new Date(right.competitionEndAt).getTime() && new Date(left.competitionEndAt).getTime() > new Date(right.competitionStartAt).getTime();
}

export function validateCompetitionConfiguration(settings: TournamentSettings): string | null {
  if (!settings.name.trim()) {
    return "Inserisci il nome della competizione.";
  }

  if (!Number.isInteger(settings.tableCount)) {
    return "Il numero di tavoli deve essere un numero intero.";
  }

  if (settings.tableCount < 1) {
    return "Il numero di tavoli deve essere almeno 1.";
  }

  if (!settings.competitionStartAt || !settings.competitionEndAt) {
    return "Imposta data e ora di inizio e fine competizione.";
  }

  if (new Date(settings.competitionStartAt).getTime() >= new Date(settings.competitionEndAt).getTime()) {
    return "La fine competizione deve essere successiva all'inizio.";
  }

  if (settings.fantasyLockAt) {
    const lockTime = new Date(settings.fantasyLockAt).getTime();
    const startTime = new Date(settings.competitionStartAt).getTime();
    const endTime = new Date(settings.competitionEndAt).getTime();

    if (lockTime > startTime) {
      return "La chiusura del mercato Fanta deve avvenire prima o in concomitanza con l'inizio della competizione.";
    }
  }

  if (settings.format === "groups") {
    if (settings.matchMode !== "single") {
      return "Il formato Champions prevede esclusivamente partite secche.";
    }
  }

  return null;
}

export function validateTournamentSettings(settings: TournamentSettings, teamCount: number): string | null {
  const configurationError = validateCompetitionConfiguration(settings);

  if (configurationError) {
    return configurationError;
  }

  if (teamCount < 2) {
    return "Seleziona almeno due squadre per la competizione.";
  }

  if (settings.format === "groups") {
    if (teamCount !== 20) {
      return "Il formato Champions richiede esattamente 20 squadre (3 partite ciascuna, 30 totali).";
    }
  }

  return null;
}

export function getScheduleSummary(settings: TournamentSettings, teams: Team[]): string {
  const teamCount = teams.length;

  if (!settings.id) {
    return "Nessuna competizione attiva.";
  }

  if (settings.format === "knockout") {
    return `${teamCount} squadre, eliminazione diretta ${settings.matchMode === "double" ? "andata/ritorno" : "partita secca"}.`;
  }

  return `${teamCount} squadre, girone unico da 3 partite ciascuna, 30 match totali; le prime 16 accedono direttamente agli ottavi, tutti a partita secca.`;
}



















