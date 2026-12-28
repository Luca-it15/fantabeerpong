import type { GroupStanding, Match, Team, TournamentSettings } from "../../types/domain";

export const PLAYOFF_TEAM_COUNTS = [30, 31, 32];
export const CHAMPIONS_TEAM_COUNTS = [20, ...PLAYOFF_TEAM_COUNTS];

export function leagueEliminations(settings: Pick<TournamentSettings, "doubleQualification" | "championsEliminatedTeams">, count: number) {
  return settings.championsEliminatedTeams ?? (PLAYOFF_TEAM_COUNTS.includes(count) ? count - 24 : null);
}

export function championsGamesPerTeam(count: number, rounds: TournamentSettings["leagueRounds31"] = 4) {
  return count === 31 ? rounds : 3;
}

export function leagueDescription(count: number, rounds?: TournamentSettings["leagueRounds31"]) {
  const games = championsGamesPerTeam(count, rounds);
  if (count === 31 && games === 3) return "3 turni, 45 partite e 3 punti per il turno di riposo";
  return `${games} partite per squadra (${count * games / 2} in totale)`;
}

export function restBonuses(matches: Match[]) {
  const league = matches.filter(match => match.stage === "group" && match.groupId === "Girone unico");
  const ids = new Set(league.flatMap(m => [m.homeTeamId, m.awayTeamId]));
  if (league.length !== 45 || ids.size !== 31) return [];
  return [1, 2, 3].map(round => {
    const games = league.filter(m => m.roundOrder === round);
    const playing = new Set(games.flatMap(m => [m.homeTeamId, m.awayTeamId]));
    return { round, teamId: [...ids].find(id => !playing.has(id)), credited: games.every(m => m.status === "completed") };
  });
}
export const DEFAULT_CHAMPIONS_QUALIFIERS = 16;
export const MAX_CHAMPIONS_ELIMINATIONS = Math.max(...CHAMPIONS_TEAM_COUNTS) - 2;

export function isQualificationScore(score: unknown): score is number {
  return typeof score === "number" && Number.isSafeInteger(score) && score >= 0;
}

export function getChampionsQualifiedCount(teamCount: number, eliminated?: number | null): number {
  return eliminated == null ? Math.min(DEFAULT_CHAMPIONS_QUALIFIERS, teamCount) : teamCount - eliminated;
}

export function getChampionsEliminationError(eliminated?: number | null, teamCount = 0): string | null {
  if (eliminated == null) return null;
  if (!Number.isInteger(eliminated) || eliminated < 0 || eliminated > MAX_CHAMPIONS_ELIMINATIONS) {
    return `Indica un numero intero di squadre eliminate tra 0 e ${MAX_CHAMPIONS_ELIMINATIONS}.`;
  }
  if (teamCount >= 2 && teamCount - eliminated < 2) {
    return "Devono qualificarsi almeno due squadre alla fase finale.";
  }
  return null;
}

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
  return CHAMPIONS_TEAM_COUNTS.includes(teams.length) && teams.every(team => isQualificationScore(qualificationScores[team.id]));
}

export function generateChampionsLeagueMatches(
  teams: Team[],
  qualificationScores: Record<string, number>,
  rounds31: TournamentSettings["leagueRounds31"] = 4
): Match[] {
  if (!hasCompleteQualifications(teams, qualificationScores)) {
    throw new Error("Servono 20, 30, 31 o 32 squadre con un punteggio di qualificazione intero non negativo.");
  }

  const ranked = getQualificationRanking(teams, qualificationScores);
  const size = ranked.length >= 31 ? 8 : 5;
  const pots = Array.from({ length: Math.ceil(ranked.length / size) }, (_, index) =>
    ranked.slice(index * size, (index + 1) * size));
  const sectionPairings: Array<Array<[number, number]>> = pots.length === 6 ? [
    // Each team faces one opponent from each third of the qualification ranking.
    [[0, 1], [2, 3], [4, 5]],
    [[0, 3], [2, 5], [4, 1]],
    [[0, 5], [2, 1], [4, 3]]
  ] : [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]]
  ];
  const matches: Match[] = [];
  const resting: Team[] = [];
  let order = 1;

  sectionPairings.forEach((pairings, sectionIndex) => {
    if (ranked.length === 31 && rounds31 === 2 && sectionIndex === 2) return;
    pairings.forEach(([leftPotIndex, rightPotIndex], pairingIndex) => {
      const leftPot = pots[leftPotIndex];
      const rightPot = pots[rightPotIndex];
      const rotation = (sectionIndex + pairingIndex) % size;

      leftPot.forEach((leftTeam, teamIndex) => {
        const rightTeam = rightPot[(teamIndex + rotation) % size];
        if (!rightTeam) {
          resting.push(leftTeam);
          return;
        }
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

  if (ranked.length === 31 && rounds31 === 2) {
    matches.push(createLeagueMatch(resting[0], resting[1], 3, order++));
  }
  if (ranked.length === 31 && rounds31 === 4) {
    // One unused slot in pot 4 leaves one team idle in each of the first three blocks.
    // Block 4 pairs teams within each pot. Block 5 pairs the four idle teams.
    for (const pot of pots) {
      for (let i = 0; i < size / 2; i++) {
        const opponent = pot[i + size / 2];
        if (opponent) matches.push(createLeagueMatch(pot[i], opponent, 4, order++));
        else resting.push(pot[i]);
      }
    }
    matches.push(createLeagueMatch(resting[0], resting[1], 5, order++));
    matches.push(createLeagueMatch(resting[2], resting[3], 5, order++));
  }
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
  bye?: boolean;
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
    winnerTeamId: input.bye ? input.home?.id ?? input.away?.id ?? null : null,
    status: input.bye ? "bye" : "scheduled",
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
  standings: ReadonlyArray<Pick<GroupStanding, "teamId">>,
  teams: Team[],
  qualifiedCount = DEFAULT_CHAMPIONS_QUALIFIERS,
  playoff = false
): Match[] {
  const teamById = new Map(teams.map(team => [team.id, team]));
  const seeds = standings.slice(0, qualifiedCount).map(row => teamById.get(row.teamId) ?? null);
  if (!Number.isInteger(qualifiedCount) || qualifiedCount < 2 || seeds.length !== qualifiedCount || seeds.some(team => !team)) {
    throw new Error("La classifica non contiene le squadre necessarie per generare la fase finale.");
  }

  const bracketSize = 2 ** Math.ceil(Math.log2(qualifiedCount));
  const labels: Record<number, string> = {
    32: "Sedicesimi di finale", 16: "Ottavi di finale", 8: "Quarti di finale", 4: "Semifinali", 2: "Finale"
  };
  let seedOrder = [1, 2];
  while (seedOrder.length < bracketSize) {
    const sum = seedOrder.length * 2 + 1;
    seedOrder = seedOrder.flatMap(seed => [seed, sum - seed]);
  }
  if (bracketSize === 16) {
    seedOrder = [1, 8, 5, 4, 6, 3, 7, 2].flatMap(seed => [seed, 17 - seed]);
  }

  if (playoff) {
    labels[32] = "Playoff";
    seedOrder = [1, 8, 4, 5, 6, 3, 7, 2].flatMap(seed => [seed, 33 - seed, 17 - seed, 16 + seed]);
  }

  let slots = seedOrder.map(seed => seeds[seed - 1] ?? null);
  const matches: Match[] = [];
  for (let roundOrder = 1; slots.length >= 2; roundOrder += 1) {
    const nextSlots: Array<Team | null> = [];
    for (let index = 0; index < slots.length; index += 2) {
      const home = slots[index];
      const away = slots[index + 1];
      const pairOrder = index / 2 + 1;
      const bye = roundOrder === 1 && Boolean(home) !== Boolean(away);
      matches.push(knockoutMatch({
        id: `ko-${roundOrder}-${pairOrder}-1`,
        label: labels[slots.length] ?? `Turno da ${slots.length}`,
        roundOrder,
        pairOrder,
        home,
        away,
        homeLabel: roundOrder > 1 ? `Vincente incontro ${index + 1}` : undefined,
        awayLabel: playoff && roundOrder === 2
          ? `Vincente ${seedOrder[index * 2 + 2]}ª–${seedOrder[index * 2 + 3]}ª`
          : roundOrder > 1 ? `Vincente incontro ${index + 2}` : undefined,
        bye,
        nextMatchId: slots.length > 2 ? `ko-${roundOrder + 1}-${Math.ceil(pairOrder / 2)}-1` : null,
        nextSlot: slots.length > 2 ? (pairOrder % 2 === 1 ? "home" : "away") : null
      }));
      nextSlots.push(bye ? home ?? away : null);
    }
    slots = nextSlots;
  }
  return matches;
}
