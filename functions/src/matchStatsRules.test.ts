import { describe, expect, it } from "vitest";
import { validateStatsPayload } from "./matchStatsRules.js";

const base = {
  stage: "group",
  homeCupsRemaining: 2,
  awayCupsRemaining: 1,
  homePlayers: [
    { participantId: "h1", cupsHit: 2, cupsDefended: 1 },
    { participantId: "h2", cupsHit: 3, cupsDefended: 2 }
  ],
  awayPlayers: [
    { participantId: "a1", cupsHit: 2, cupsDefended: 0 },
    { participantId: "a2", cupsHit: 2, cupsDefended: 2 }
  ],
  expectedHomeIds: ["h1", "h2"],
  expectedAwayIds: ["a1", "a2"]
};

describe("validateStatsPayload", () => {
  it("accepts a valid group result", () => {
    expect(validateStatsPayload(base)).toEqual([]);
  });

  it("rejects mismatched hits and defenses above the stage limit", () => {
    expect(validateStatsPayload({
      ...base,
      homePlayers: [
        { participantId: "h1", cupsHit: 1, cupsDefended: 4 },
        { participantId: "h2", cupsHit: 1, cupsDefended: 3 }
      ]
    })).toEqual(expect.arrayContaining([
      "match/home-hit-total-mismatch",
      "match/home-defenses-over-limit"
    ]));
  });
});
