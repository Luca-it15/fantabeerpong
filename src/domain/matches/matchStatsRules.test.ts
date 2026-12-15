import { describe, expect, it } from "vitest";
import { getCupLimitForStage, validateMatchStats } from "./matchStatsRules";

const participants = {
  home: ["home-1", "home-2"] as [string, string],
  away: ["away-1", "away-2"] as [string, string]
};

describe("getCupLimitForStage", () => {
  it("uses six cups for groups and ten after groups", () => {
    expect(getCupLimitForStage("group")).toBe(6);
    expect(getCupLimitForStage("shotout")).toBe(10);
    expect(getCupLimitForStage("knockout")).toBe(10);
  });
});

describe("validateMatchStats", () => {
  it("accepts hit totals matching the opponent cups removed", () => {
    expect(
      validateMatchStats({
        stage: "group",
        home: {
          cupsRemaining: 2,
          players: [
            { participantId: "home-1", cupsHit: 2, cupsDefended: 1 },
            { participantId: "home-2", cupsHit: 3, cupsDefended: 2 }
          ]
        },
        away: {
          cupsRemaining: 1,
          players: [
            { participantId: "away-1", cupsHit: 2, cupsDefended: 0 },
            { participantId: "away-2", cupsHit: 2, cupsDefended: 2 }
          ]
        },
        participants
      })
    ).toEqual({ valid: true, errors: [] });
  });

  it("rejects hit totals that do not match cups removed", () => {
    const result = validateMatchStats({
      stage: "group",
      home: {
        cupsRemaining: 2,
        players: [
          { participantId: "home-1", cupsHit: 1, cupsDefended: 0 },
          { participantId: "home-2", cupsHit: 1, cupsDefended: 0 }
        ]
      },
      away: {
        cupsRemaining: 1,
        players: [
          { participantId: "away-1", cupsHit: 2, cupsDefended: 0 },
          { participantId: "away-2", cupsHit: 2, cupsDefended: 0 }
        ]
      },
      participants
    });

    expect(result.errors).toContain("match/home-hit-total-mismatch");
  });

  it("rejects team defenses above the phase limit", () => {
    const result = validateMatchStats({
      stage: "group",
      home: {
        cupsRemaining: 2,
        players: [
          { participantId: "home-1", cupsHit: 2, cupsDefended: 4 },
          { participantId: "home-2", cupsHit: 3, cupsDefended: 3 }
        ]
      },
      away: {
        cupsRemaining: 1,
        players: [
          { participantId: "away-1", cupsHit: 2, cupsDefended: 0 },
          { participantId: "away-2", cupsHit: 2, cupsDefended: 0 }
        ]
      },
      participants
    });

    expect(result.errors).toContain("match/home-defenses-over-limit");
  });

  it("rejects statistics assigned to players outside the match snapshot", () => {
    const result = validateMatchStats({
      stage: "knockout",
      home: {
        cupsRemaining: 8,
        players: [
          { participantId: "intruder", cupsHit: 1, cupsDefended: 0 },
          { participantId: "home-2", cupsHit: 1, cupsDefended: 0 }
        ]
      },
      away: {
        cupsRemaining: 8,
        players: [
          { participantId: "away-1", cupsHit: 1, cupsDefended: 0 },
          { participantId: "away-2", cupsHit: 1, cupsDefended: 0 }
        ]
      },
      participants
    });

    expect(result.errors).toContain("match/invalid-home-participant");
  });
});
