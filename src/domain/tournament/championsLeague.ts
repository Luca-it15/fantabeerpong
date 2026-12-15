import type { GroupStanding, Match, Team } from "../../types/domain";

export const CHAMPIONS_TEAM_COUNT = 20;
export const CHAMPIONS_LEAGUE_MATCHES = 30;
export const CHAMPIONS_MATCHES_PER_TEAM = 3;

function createLeagueMatch(
  home: Team,
  away: Team,
  section: number,
  order: number
): Match {
  return {
    id: `league-${String(order).padStart(2, "0")}`,
    stage: "group",
    stageLabel: `Blocco ${section}`,
    roundOrder: section,
    pairOrder: order,
    leg: 1,
    groupId: "Girone unico",
    homeTeamId: home.id,
    awayTeamId: away.id,
    homeTeamName: home.name,
    awayTeamName: away.name,
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    tableNumber: null,
    tableOrder: order,
    nextMatchId: null,
    nextSlot: null,
    homeSeedLabel: null,
    awaySeedLabel: null,
    timerStartedAt: null,
    timerDurationSeconds: null
  };
}

export function getQualificationRanking(
  teams: Team[],
  qualificationScores: Record<string, number>
): Team[] {
  return [...teams].sort((left, right) => {
    const scoreDifference = (qualificationScores[right.id] ?? -1) - (qualificationScores[left.id] ?? -1);
    return scoreDifference || left.name.localeCompare(right.name, "it");
  });
}

export function hasCompleteQualifications(
  teams: Team[],
  qualificationScores: Record<string, number>
): boolean {
  return teams.length === CHAMPIONS_TEAM_COUNT && teams.every((team) => {
    const score = qualificationScores[team.id];
    return Number.isInteger(score) && score >= 0 && score <= 10;
  });
}

export function generateChampionsLeagueMatches(
  teams: Team[],
  qualificationScores: Record<string, number>
): Match[] {
  if (!hasCompleteQualifications(teams, qualificationScores)) {
    throw new Error("Servono 20 squadre con un punteggio qualificazione da 0 a 10.");
  }

  const ranked = getQualificationRanking(teams, qualificationScores);
  const pots = Array.from({ length: 4 }, (_, index) => ranked.slice(index * 5, index * 5 + 5));
  const sectionPairings: Array<Array<[number, number]>> = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]]
  ];
  const matches: Match[] = [];
  let order = 1;

  sectionPairings.forEach((pairings, sectionIndex) => {
    pairings.forEach(([leftPotIndex, rightPotIndex], pairingIndex) => {
      const leftPot = pots[leftPotIndex];
      const rightPot = pots[rightPotIndex];
      const rotation = (sectionIndex + pairingIndex) % 5;

      leftPot.forEach((leftTeam, teamIndex) => {
        const rightTeam = rightPot[(teamIndex + rotation) % 5];
        const swapHome = (sectionIndex + teamIndex + pairingIndex) % 2 === 1;
        matches.push(createLeagueMatch(
          swapHome ? rightTeam : leftTeam,
          swapHome ? leftTeam : rightTeam,
          sectionIndex + 1,
          order
        ));
        order += 1;
      });
    });
  });

  return matches;
}

function knockoutMatch(input: {
  id: string;
  label: string;
  roundOrder: number;
  pairOrder: number;
  home: Team | null;
  away: Team | null;
  homeLabel?: string;
  awayLabel?: string;
  nextMatchId: string | null;
  nextSlot: "home" | "away" | null;
}): Match {
  return {
    id: input.id,
    stage: "knockout",
    stageLabel: input.label,
    roundOrder: input.roundOrder,
    pairOrder: input.pairOrder,
    leg: 1,
    groupId: null,
    homeTeamId: input.home?.id ?? null,
    awayTeamId: input.away?.id ?? null,
    homeTeamName: input.home?.name ?? input.homeLabel ?? "Da definire",
    awayTeamName: input.away?.name ?? input.awayLabel ?? "Da definire",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    tableNumber: null,
    tableOrder: null,
    nextMatchId: input.nextMatchId,
    nextSlot: input.nextSlot,
    homeSeedLabel: input.homeLabel ?? null,
    awaySeedLabel: input.awayLabel ?? null,
    timerStartedAt: null,
    timerDurationSeconds: null
  };
}

export function generateChampionsKnockoutMatches(
  standings: GroupStanding[],
  teams: Team[]
): Match[] {
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const seeds = standings.map((row) => teamById.get(row.teamId) ?? null);
  if (seeds.length < 16 || seeds.slice(0, 16).some((team) => !team)) {
    throw new Error("La classifica deve contenere almeno 16 squadre prima di generare la fase finale.");
  }

  const roundOf16Pairs: Array<[number, number]> = [
    [0, 15],
    [7, 8],
    [4, 11],
    [3, 12],
    [5, 10],
    [2, 13],
    [6, 9],
    [1, 14]
  ];
  const roundOf16 = roundOf16Pairs.map(([homeSeed, awaySeed], index) => knockoutMatch({
    id: `ko-1-${index + 1}-1`,
    label: "Ottavi di finale",
    roundOrder: 1,
    pairOrder: index + 1,
    home: seeds[homeSeed],
    away: seeds[awaySeed],
    nextMatchId: `ko-2-${Math.floor(index / 2) + 1}-1`,
    nextSlot: index % 2 === 0 ? "home" : "away"
  }));
  const quarters = [0, 1, 2, 3].map((index) => knockoutMatch({
    id: `ko-2-${index + 1}-1`,
    label: "Quarti di finale",
    roundOrder: 2,
    pairOrder: index + 1,
    home: null,
    away: null,
    homeLabel: `Vincente ottavo ${index * 2 + 1}`,
    awayLabel: `Vincente ottavo ${index * 2 + 2}`,
    nextMatchId: `ko-3-${Math.floor(index / 2) + 1}-1`,
    nextSlot: index % 2 === 0 ? "home" : "away"
  }));
  const semifinals = [0, 1].map((index) => knockoutMatch({
    id: `ko-3-${index + 1}-1`,
    label: "Semifinali",
    roundOrder: 3,
    pairOrder: index + 1,
    home: null,
    away: null,
    homeLabel: `Vincente quarto ${index * 2 + 1}`,
    awayLabel: `Vincente quarto ${index * 2 + 2}`,
    nextMatchId: "ko-4-1-1",
    nextSlot: index === 0 ? "home" : "away"
  }));
  const final = knockoutMatch({
    id: "ko-4-1-1",
    label: "Finale",
    roundOrder: 4,
    pairOrder: 1,
    home: null,
    away: null,
    homeLabel: "Vincente semifinale 1",
    awayLabel: "Vincente semifinale 2",
    nextMatchId: null,
    nextSlot: null
  });

  return [...roundOf16, ...quarters, ...semifinals, final];
}
