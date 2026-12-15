import type { MatchStage } from "../../types/domain";
import type { MatchStatsInput, TeamMatchStats } from "../../types/matchStats";

export type MatchStatsError =
  | "match/home-hit-total-mismatch"
  | "match/away-hit-total-mismatch"
  | "match/home-defenses-over-limit"
  | "match/away-defenses-over-limit"
  | "match/invalid-home-participant"
  | "match/invalid-away-participant"
  | "match/invalid-number"
  | "match/cups-remaining-out-of-range";

export function getCupLimitForStage(stage: MatchStage): number {
  return stage === "group" ? 6 : 10;
}

function sumTeamStats(team: TeamMatchStats, field: "cupsHit" | "cupsDefended") {
  return team.players.reduce((total, player) => total + player[field], 0);
}

function hasOnlyValidIntegers(team: TeamMatchStats) {
  return [team.cupsRemaining, ...team.players.flatMap((player) => [player.cupsHit, player.cupsDefended])]
    .every((value) => Number.isInteger(value) && value >= 0);
}

function hasExpectedParticipants(actual: TeamMatchStats, expected: [string, string]) {
  const actualIds = actual.players.map((player) => player.participantId).sort();
  const expectedIds = [...expected].sort();
  return actualIds.length === 2 && actualIds.every((id, index) => id === expectedIds[index]);
}

export function validateMatchStats(input: MatchStatsInput): {
  valid: boolean;
  errors: MatchStatsError[];
} {
  const limit = getCupLimitForStage(input.stage);
  const errors: MatchStatsError[] = [];

  if (!hasOnlyValidIntegers(input.home) || !hasOnlyValidIntegers(input.away)) {
    errors.push("match/invalid-number");
  }

  if (
    input.home.cupsRemaining > limit ||
    input.away.cupsRemaining > limit
  ) {
    errors.push("match/cups-remaining-out-of-range");
  }

  if (sumTeamStats(input.home, "cupsHit") !== limit - input.away.cupsRemaining) {
    errors.push("match/home-hit-total-mismatch");
  }

  if (sumTeamStats(input.away, "cupsHit") !== limit - input.home.cupsRemaining) {
    errors.push("match/away-hit-total-mismatch");
  }

  if (sumTeamStats(input.home, "cupsDefended") > limit) {
    errors.push("match/home-defenses-over-limit");
  }

  if (sumTeamStats(input.away, "cupsDefended") > limit) {
    errors.push("match/away-defenses-over-limit");
  }

  if (!hasExpectedParticipants(input.home, input.participants.home)) {
    errors.push("match/invalid-home-participant");
  }

  if (!hasExpectedParticipants(input.away, input.participants.away)) {
    errors.push("match/invalid-away-participant");
  }

  return { valid: errors.length === 0, errors };
}
