import type { ServerMatch, ServerTournamentSettings } from "./matchResultEngine.js";

const stageOrder = { group: 0, shotout: 1, knockout: 2 } as const;

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function compareQueue(left: ServerMatch, right: ServerMatch) {
  return stageOrder[left.stage] - stageOrder[right.stage]
    || left.roundOrder - right.roundOrder
    || left.pairOrder - right.pairOrder
    || left.leg - right.leg
    || left.id.localeCompare(right.id);
}

function validTable(match: ServerMatch, tableCount: number): match is ServerMatch & { tableNumber: number } {
  return positiveInteger(match.tableNumber) && match.tableNumber <= tableCount;
}

function validOrder(match: ServerMatch): match is ServerMatch & { tableOrder: number } {
  return positiveInteger(match.tableOrder);
}

function compareExisting(left: ServerMatch, right: ServerMatch) {
  return (validOrder(left) ? left.tableOrder : Number.MAX_SAFE_INTEGER)
    - (validOrder(right) ? right.tableOrder : Number.MAX_SAFE_INTEGER)
    || compareQueue(left, right);
}

export function assignServerMatchesToTables(
  matches: ServerMatch[],
  tableCount: number,
  options?: { preserveAssigned?: boolean }
): ServerMatch[] {
  if (!positiveInteger(tableCount)) throw new Error("match/invalid-table-count");
  const preserve = options?.preserveAssigned === true;
  const next = matches.map((match) => ({ ...match }));
  const loads = Array.from({ length: tableCount }, () => 0);

  if (preserve) {
    next.forEach((match) => {
      if (validTable(match, tableCount)) loads[match.tableNumber - 1] += 1;
    });
  }

  [...next]
    .filter((match) => !preserve || !validTable(match, tableCount))
    .sort(compareQueue)
    .forEach((match) => {
      let target = 0;
      for (let index = 1; index < loads.length; index += 1) {
        if (loads[index] < loads[target]) target = index;
      }
      loads[target] += 1;
      match.tableNumber = target + 1;
      match.tableOrder = loads[target];
    });

  const orderById = new Map<string, number>();
  for (let table = 1; table <= tableCount; table += 1) {
    next
      .filter((match) => match.tableNumber === table)
      .sort(compareExisting)
      .forEach((match, index) => orderById.set(match.id, index + 1));
  }
  return next.map((match) => ({ ...match, tableOrder: orderById.get(match.id) ?? match.tableOrder }));
}

function playable(match: ServerMatch, settings: ServerTournamentSettings) {
  if (match.status !== "scheduled" || !match.homeTeamId) return false;
  if (match.stage !== "shotout" && !match.awayTeamId) return false;
  if (settings.competitionStage === "groups") return match.stage === "group";
  if (settings.competitionStage === "shotout") return match.stage === "shotout";
  if (settings.competitionStage === "knockout") {
    return match.stage === "knockout"
      && settings.visibleKnockoutRound !== null
      && match.roundOrder === settings.visibleKnockoutRound;
  }
  return false;
}

function conflict(match: ServerMatch, teams: Set<string>) {
  return Boolean(
    (match.homeTeamId && teams.has(match.homeTeamId))
    || (match.awayTeamId && teams.has(match.awayTeamId))
  );
}

function occupy(match: ServerMatch, teams: Set<string>) {
  if (match.homeTeamId) teams.add(match.homeTeamId);
  if (match.awayTeamId) teams.add(match.awayTeamId);
}

export function selectServerActiveMatchesByTable(
  matches: ServerMatch[],
  settings: ServerTournamentSettings,
  current: Record<string, string>
): Record<string, string> {
  if (!settings.tournamentStartedAt || !positiveInteger(settings.tableCount)) return {};
  if (settings.competitionStage === "setup" || settings.competitionStage === "completed") return {};

  const byId = new Map(matches.map((match) => [match.id, match]));
  const active: Record<string, string> = {};
  const selected = new Set<string>();
  const occupied = new Set<string>();

  for (let table = 1; table <= settings.tableCount; table += 1) {
    const candidate = byId.get(current[String(table)] ?? "");
    if (!candidate || selected.has(candidate.id)
      || !playable(candidate, settings) || conflict(candidate, occupied)) continue;
    candidate.tableNumber = table;
    active[String(table)] = candidate.id;
    selected.add(candidate.id);
    occupy(candidate, occupied);
  }

  for (let table = 1; table <= settings.tableCount; table += 1) {
    const key = String(table);
    if (active[key]) continue;
    const candidate = [...matches]
      .sort(compareQueue)
      .find((match) => !selected.has(match.id) && playable(match, settings) && !conflict(match, occupied));
    if (!candidate) continue;
    candidate.tableNumber = table;
    candidate.tableOrder = candidate.pairOrder;
    active[key] = candidate.id;
    selected.add(candidate.id);
    occupy(candidate, occupied);
  }
  return active;
}

export function isServerMatchLive(matchId: string, active: Record<string, string>) {
  return Object.values(active).includes(matchId);
}
