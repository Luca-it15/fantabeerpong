import type {
  BeerPongPodiumEntry,
  FantasyPodiumEntry,
  FantasyRankingRow,
  HallOfFameSnapshot,
  HallOfFameTeamSnapshot,
  Match,
  Team,
  TournamentSettings
} from "../../types/domain";

type SnapshotInput = {
  competition: TournamentSettings;
  editionNumber: number;
  teams: Team[];
  matches: Match[];
  fantasyRanking: FantasyRankingRow[];
};

function resolveSeriesWinner(series: Match[]): string | null {
  if (series.length === 0 || series.some((match) => match.status !== "completed")) {
    return null;
  }

  const wins = new Map<string, number>();
  const scores = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) {
      return null;
    }

    wins.set(match.winnerTeamId, (wins.get(match.winnerTeamId) ?? 0) + 1);
    scores.set(match.homeTeamId, (scores.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scores.set(match.awayTeamId, (scores.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));

    if (match.leg === 2) {
      secondLegWinner = match.winnerTeamId;
    }
  }

  const [firstTeam, secondTeam] = [...scores.keys()];

  if (!firstTeam || !secondTeam) {
    return null;
  }

  const firstWins = wins.get(firstTeam) ?? 0;
  const secondWins = wins.get(secondTeam) ?? 0;

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? firstTeam : secondTeam;
  }

  const firstScore = scores.get(firstTeam) ?? 0;
  const secondScore = scores.get(secondTeam) ?? 0;

  if (firstScore !== secondScore) {
    return firstScore > secondScore ? firstTeam : secondTeam;
  }

  return secondLegWinner;
}

function groupRoundSeries(matches: Match[], roundOrder: number) {
  const grouped = new Map<number, Match[]>();

  matches
    .filter((match) => match.stage === "knockout" && match.roundOrder === roundOrder)
    .forEach((match) => {
      const series = grouped.get(match.pairOrder) ?? [];
      series.push(match);
      grouped.set(match.pairOrder, series);
    });

  return [...grouped.values()].map((series) => [...series].sort((left, right) => left.leg - right.leg));
}

function snapshotTeam(team: Team): HallOfFameTeamSnapshot {
  return {
    id: team.id,
    name: team.name,
    imageUrl: team.imageUrl ?? null,
    players: team.playerSummaries.map((player) => ({
      id: player.id,
      displayName: player.label || player.fullName,
      profileImageUrl: player.profileImageUrl
    }))
  };
}

function findTeam(teamId: string, teamsById: Map<string, Team>) {
  const team = teamsById.get(teamId);

  if (!team) {
    throw new Error(`Squadra ${teamId} non trovata durante la creazione dello storico.`);
  }

  return team;
}

function buildBeerPongPodium(teams: Team[], matches: Match[]): BeerPongPodiumEntry[] {
  const roundOrders = [...new Set(matches
    .filter((match) => match.stage === "knockout")
    .map((match) => match.roundOrder))]
    .sort((left, right) => left - right);

  if (roundOrders.length < 2) {
    throw new Error("Servono semifinali e finale complete per creare il podio Beer Pong.");
  }

  const finalOrder = roundOrders[roundOrders.length - 1];
  const semifinalOrder = roundOrders[roundOrders.length - 2];
  const finalSeries = groupRoundSeries(matches, finalOrder);
  const semifinalSeries = groupRoundSeries(matches, semifinalOrder);

  if (finalSeries.length !== 1 || semifinalSeries.length !== 2) {
    throw new Error("Semifinali o finale non valide per creare il podio Beer Pong.");
  }

  const finalReference = finalSeries[0][0];
  const championId = resolveSeriesWinner(finalSeries[0]);

  if (!championId || !finalReference.homeTeamId || !finalReference.awayTeamId) {
    throw new Error("La finale non è completa.");
  }

  const runnerUpId = finalReference.homeTeamId === championId
    ? finalReference.awayTeamId
    : finalReference.homeTeamId;
  const thirdPlaceIds = semifinalSeries.map((series) => {
    const reference = series[0];
    const winnerId = resolveSeriesWinner(series);

    if (!winnerId || !reference.homeTeamId || !reference.awayTeamId) {
      throw new Error("Le semifinali non sono complete.");
    }

    return reference.homeTeamId === winnerId ? reference.awayTeamId : reference.homeTeamId;
  });
  const teamsById = new Map(teams.map((team) => [team.id, team]));

  return [
    { placement: 1, team: snapshotTeam(findTeam(championId, teamsById)) },
    { placement: 2, team: snapshotTeam(findTeam(runnerUpId, teamsById)) },
    ...thirdPlaceIds.map((teamId) => ({
      placement: 3 as const,
      team: snapshotTeam(findTeam(teamId, teamsById))
    }))
  ];
}

function buildFantasyPodium(ranking: FantasyRankingRow[]): FantasyPodiumEntry[] {
  if (ranking.length < 3) {
    throw new Error("Servono almeno tre squadre Fanta per creare il podio completo.");
  }

  return ranking.slice(0, 3).map((row, index) => {
    const captain = row.picks.find((team) => team.id === row.captainTeamId) ?? null;

    return {
      placement: (index + 1) as 1 | 2 | 3,
      ownerId: row.ownerId,
      displayName: row.displayName,
      points: row.points,
      captainTeam: captain ? snapshotTeam(captain) : null,
      picks: row.picks.map(snapshotTeam)
    };
  });
}

export function buildHallOfFameSnapshot({
  competition,
  editionNumber,
  teams,
  matches,
  fantasyRanking
}: SnapshotInput): HallOfFameSnapshot {
  if (competition.competitionStage !== "completed") {
    throw new Error("La competizione deve essere conclusa prima di archiviarla.");
  }

  return {
    id: competition.id,
    competitionId: competition.id,
    competitionName: `${editionNumber}ª edizione`,
    editionNumber,
    completedAt: competition.competitionEndAt,
    beerPongPodium: buildBeerPongPodium(teams, matches),
    fantasyPodium: buildFantasyPodium(fantasyRanking)
  };
}

export function buildNextEditionDraft(source: TournamentSettings, editionNumber: number): TournamentSettings {
  return {
    ...source,
    id: "",
    name: `${editionNumber}ª edizione`,
    editionNumber,
    sourceCompetitionId: source.id,
    archivedAt: null,
    competitionStartAt: null,
    competitionEndAt: null,
    fantasyLockAt: null,
    competitionStage: "setup",
    tournamentStartedAt: null,
    activeMatchIdsByTable: {},
    visibleKnockoutRound: null,
    teamIds: [],
    groupDrawAssignments: {},
    finalStageGenerated: false,
    createdAt: undefined,
    updatedAt: undefined
  };
}

export function buildEditionRolloverCleanup(input: {
  competitionId: string;
  competitionTeamIds?: string[];
  teams: Array<{
    id: string;
    competitionId?: string;
    status?: string;
    memberIds?: string[];
    [key: string]: unknown;
  }>;
  users: Array<{ uid: string; activeTeamId?: string | null }>;
  requests: Array<{ id: string; competitionId?: string; status?: string }>;
}) {
  const competitionTeamIds = new Set(input.competitionTeamIds ?? []);
  const teamIds = input.teams
    .filter((team) => team.competitionId === input.competitionId || competitionTeamIds.has(team.id))
    .map((team) => team.id);
  const teamIdSet = new Set(teamIds);

  return {
    teamIds,
    userIds: input.users
      .filter((user) => Boolean(user.activeTeamId && teamIdSet.has(user.activeTeamId)))
      .map((user) => user.uid),
    requestIds: input.requests
      .filter((request) => request.competitionId === input.competitionId && request.status === "pending")
      .map((request) => request.id)
  };
}
