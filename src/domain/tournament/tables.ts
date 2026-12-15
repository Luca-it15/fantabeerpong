import type { Match, TournamentSettings } from "../../types/domain";

const stageOrder = {
  group: 0,
  shotout: 1,
  knockout: 2
} as const;

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function validateTableCount(tableCount: number) {
  if (!isPositiveInteger(tableCount)) {
    throw new Error("Il numero di tavoli deve essere un intero positivo.");
  }
}

function compareQueue(left: Match, right: Match) {
  return stageOrder[left.stage] - stageOrder[right.stage]
    || left.roundOrder - right.roundOrder
    || left.pairOrder - right.pairOrder
    || left.leg - right.leg
    || left.id.localeCompare(right.id);
}

function hasValidTable(match: Match, tableCount: number): match is Match & { tableNumber: number } {
  return isPositiveInteger(match.tableNumber) && match.tableNumber <= tableCount;
}

function hasValidOrder(match: Match): match is Match & { tableOrder: number } {
  return isPositiveInteger(match.tableOrder);
}

function compareExistingOrder(left: Match, right: Match) {
  const leftOrder = hasValidOrder(left) ? left.tableOrder : Number.MAX_SAFE_INTEGER;
  const rightOrder = hasValidOrder(right) ? right.tableOrder : Number.MAX_SAFE_INTEGER;
  return leftOrder - rightOrder || compareQueue(left, right);
}

function groupMatchesByTable(matches: Match[], tableCount: number) {
  const queues = Array.from({ length: tableCount }, () => [] as Match[]);
  matches.forEach((match) => {
    if (hasValidTable(match, tableCount)) {
      queues[match.tableNumber - 1].push(match);
    }
  });
  return queues;
}

function compactTableOrders(matches: Match[], tableCount: number) {
  const orders = new Map<string, number>();
  groupMatchesByTable(matches, tableCount).forEach((queue) => {
    queue
      .sort(compareExistingOrder)
      .forEach((match, index) => orders.set(match.id, index + 1));
  });
  return matches.map((match) => ({
    ...match,
    tableOrder: orders.get(match.id) ?? match.tableOrder
  }));
}

export function assignMatchesToTables(
  matches: Match[],
  tableCount: number,
  options?: { preserveAssigned?: boolean }
): Match[] {
  validateTableCount(tableCount);
  const preserveAssigned = options?.preserveAssigned === true;
  const loads = Array.from({ length: tableCount }, () => 0);
  const nextOrders = Array.from({ length: tableCount }, () => 0);
  const next = matches.map((match) => ({ ...match }));

  if (preserveAssigned) {
    next.forEach((match) => {
      if (hasValidTable(match, tableCount)) {
        const tableIndex = match.tableNumber - 1;
        loads[tableIndex] += 1;
        if (hasValidOrder(match)) {
          nextOrders[tableIndex] = Math.max(nextOrders[tableIndex], match.tableOrder);
        }
      }
    });
  }

  [...next]
    .filter((match) => !preserveAssigned || !hasValidTable(match, tableCount))
    .sort(compareQueue)
    .forEach((match) => {
      let tableIndex = 0;
      for (let index = 1; index < loads.length; index += 1) {
        if (loads[index] < loads[tableIndex]) tableIndex = index;
      }
      loads[tableIndex] += 1;
      nextOrders[tableIndex] += 1;
      match.tableNumber = tableIndex + 1;
      match.tableOrder = nextOrders[tableIndex];
    });

  return compactTableOrders(next, tableCount);
}

export function isMatchInPlayablePhase(match: Match, settings: TournamentSettings): boolean {
  if (settings.competitionStage === "groups") return match.stage === "group";
  if (settings.competitionStage === "shotout") return match.stage === "shotout";
  if (settings.competitionStage === "knockout") {
    return match.stage === "knockout"
      && settings.visibleKnockoutRound !== null
      && match.roundOrder === settings.visibleKnockoutRound;
  }
  return false;
}

function isConcretePlayableMatch(match: Match, settings: TournamentSettings) {
  return isMatchInPlayablePhase(match, settings)
    && match.status === "scheduled"
    && Boolean(match.homeTeamId)
    && (match.stage === "shotout" || Boolean(match.awayTeamId));
}

function hasTeamConflict(match: Match, occupiedTeams: Set<string>) {
  return Boolean(
    (match.homeTeamId && occupiedTeams.has(match.homeTeamId))
    || (match.awayTeamId && occupiedTeams.has(match.awayTeamId))
  );
}

function occupyMatchTeams(match: Match, occupiedTeams: Set<string>) {
  if (match.homeTeamId) occupiedTeams.add(match.homeTeamId);
  if (match.awayTeamId) occupiedTeams.add(match.awayTeamId);
}

export function selectActiveMatchesByTable(
  matches: Match[],
  settings: TournamentSettings,
  current: Record<string, string>
): Record<string, string> {
  if (
    !settings.tournamentStartedAt
    || settings.competitionStage === "setup"
    || settings.competitionStage === "completed"
    || !isPositiveInteger(settings.tableCount)
  ) {
    return {};
  }

  const byId = new Map(matches.map((match) => [match.id, match]));
  const active: Record<string, string> = {};
  const selectedIds = new Set<string>();
  const occupiedTeams = new Set<string>();

  for (let table = 1; table <= settings.tableCount; table += 1) {
    const key = String(table);
    const matchId = current[key];
    const candidate = matchId ? byId.get(matchId) : undefined;
    if (
      !candidate
      || selectedIds.has(candidate.id)
      || !isConcretePlayableMatch(candidate, settings)
      || hasTeamConflict(candidate, occupiedTeams)
    ) {
      continue;
    }
    candidate.tableNumber = table;
    active[key] = candidate.id;
    selectedIds.add(candidate.id);
    occupyMatchTeams(candidate, occupiedTeams);
  }

  const waitingQueue = [...matches].sort(compareQueue);
  for (let table = 1; table <= settings.tableCount; table += 1) {
    const key = String(table);
    if (active[key]) continue;
    const candidate = waitingQueue.find((match) => (
        !selectedIds.has(match.id)
        && isConcretePlayableMatch(match, settings)
        && !hasTeamConflict(match, occupiedTeams)
      ));
    if (!candidate) continue;
    candidate.tableNumber = table;
    candidate.tableOrder = candidate.pairOrder;
    active[key] = candidate.id;
    selectedIds.add(candidate.id);
    occupyMatchTeams(candidate, occupiedTeams);
  }

  return active;
}

export function isMatchLive(matchId: string, activeMap: Record<string, string>): boolean {
  return Object.values(activeMap).includes(matchId);
}

export function getTournamentStartState(input: {
  hasSchedule: boolean;
  tournamentStartedAt: string | null;
}): { canStart: boolean; label: string } {
  if (input.tournamentStartedAt) return { canStart: false, label: "Torneo avviato" };
  if (!input.hasSchedule) return { canStart: false, label: "Genera prima il calendario" };
  return { canStart: true, label: "Avvia torneo" };
}
