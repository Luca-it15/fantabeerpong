export interface PlayerStatInput {
  participantId: string;
  cupsHit: number;
  cupsDefended: number;
}

export interface StatsPayload {
  stage: string;
  homeCupsRemaining: number;
  awayCupsRemaining: number;
  homePlayers: PlayerStatInput[];
  awayPlayers: PlayerStatInput[];
  expectedHomeIds: string[];
  expectedAwayIds: string[];
}

export function cupLimit(stage: string) {
  return stage === "group" ? 6 : 10;
}

export function validateStatsPayload(input: StatsPayload) {
  const limit = cupLimit(input.stage);
  const errors: string[] = [];
  const allNumbers = [
    input.homeCupsRemaining,
    input.awayCupsRemaining,
    ...input.homePlayers.flatMap((player) => [player.cupsHit, player.cupsDefended]),
    ...input.awayPlayers.flatMap((player) => [player.cupsHit, player.cupsDefended])
  ];
  if (!allNumbers.every((value) => Number.isInteger(value) && value >= 0)) {
    errors.push("match/invalid-number");
  }
  if (input.homeCupsRemaining > limit || input.awayCupsRemaining > limit) {
    errors.push("match/cups-remaining-out-of-range");
  }
  const sum = (players: PlayerStatInput[], field: "cupsHit" | "cupsDefended") =>
    players.reduce((total, player) => total + player[field], 0);
  if (sum(input.homePlayers, "cupsHit") !== limit - input.awayCupsRemaining) {
    errors.push("match/home-hit-total-mismatch");
  }
  if (sum(input.awayPlayers, "cupsHit") !== limit - input.homeCupsRemaining) {
    errors.push("match/away-hit-total-mismatch");
  }
  if (sum(input.homePlayers, "cupsDefended") > limit) {
    errors.push("match/home-defenses-over-limit");
  }
  if (sum(input.awayPlayers, "cupsDefended") > limit) {
    errors.push("match/away-defenses-over-limit");
  }
  const sameIds = (actual: PlayerStatInput[], expected: string[]) =>
    actual.map((player) => player.participantId).sort().join("|") === [...expected].sort().join("|");
  if (!sameIds(input.homePlayers, input.expectedHomeIds)) errors.push("match/invalid-home-participant");
  if (!sameIds(input.awayPlayers, input.expectedAwayIds)) errors.push("match/invalid-away-participant");
  return errors;
}
