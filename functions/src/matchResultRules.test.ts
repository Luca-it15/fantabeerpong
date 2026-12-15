import { describe, expect, it } from "vitest";
import {
  canProposeResult,
  canResolveProposal,
  getOpponentNotificationRecipients,
  getUserTeamForMatch,
  normalizeRejectionReason,
  validateOfficialResultInput,
  type MatchProposalState,
  type ProposalResolutionState,
  type ResultInput
} from "./matchResultRules.js";

const validResult: ResultInput = {
  homeTeamId: "home",
  awayTeamId: "away",
  homeScore: 10,
  awayScore: 7,
  winnerTeamId: "home"
};

describe("validateOfficialResultInput", () => {
  it.each([
    ["negative home score", { homeScore: -1 }],
    ["negative away score", { awayScore: -1 }],
    ["fractional home score", { homeScore: 1.5 }],
    ["fractional away score", { awayScore: 2.5 }],
    ["NaN home score", { homeScore: Number.NaN }],
    ["infinite away score", { awayScore: Number.POSITIVE_INFINITY }],
    ["string home score", { homeScore: "10" as unknown as number }]
  ])("rejects %s", (_label, patch) => {
    expect(validateOfficialResultInput({ ...validResult, ...patch })).toBe("match/invalid-score");
  });

  it("rejects tied scores", () => {
    expect(validateOfficialResultInput({
      ...validResult,
      homeScore: 8,
      awayScore: 8
    })).toBe("match/tied-score");
  });

  it("rejects a winner outside the match", () => {
    expect(validateOfficialResultInput({
      ...validResult,
      winnerTeamId: "unrelated"
    })).toBe("match/invalid-winner");
  });

  it.each([
    ["home", 4, 7],
    ["away", 9, 3]
  ])("rejects %s as winner with the lower score", (winnerTeamId, homeScore, awayScore) => {
    expect(validateOfficialResultInput({
      ...validResult,
      homeScore,
      awayScore,
      winnerTeamId
    })).toBe("match/winner-score-mismatch");
  });

  it("accepts a valid result", () => {
    expect(validateOfficialResultInput(validResult)).toBeUndefined();
  });
});

describe("match membership and proposal authorization", () => {
  const homeMemberIds = ["home-owner", "home-mate"];
  const awayMemberIds = ["away-owner", "away-mate"];
  const validProposalState: MatchProposalState = {
    homeTeamId: "home",
    awayTeamId: "away",
    stage: "group",
    status: "scheduled",
    winnerTeamId: null,
    hasPendingProposal: false
  };
  const pendingResolutionState: ProposalResolutionState = {
    proposalStatus: "pending",
    matchStatus: "scheduled",
    winnerTeamId: null
  };

  it("finds the user's side in the match", () => {
    expect(getUserTeamForMatch("home-mate", homeMemberIds, awayMemberIds)).toBe("home");
    expect(getUserTeamForMatch("away-owner", homeMemberIds, awayMemberIds)).toBe("away");
    expect(getUserTeamForMatch("unrelated", homeMemberIds, awayMemberIds)).toBeNull();
  });

  it("fails closed when the user belongs to both teams", () => {
    const overlappingHomeIds = [...homeMemberIds, "overlap"];
    const overlappingAwayIds = [...awayMemberIds, "overlap"];

    expect(getUserTeamForMatch("overlap", overlappingHomeIds, overlappingAwayIds)).toBeNull();
    expect(canProposeResult(
      "overlap",
      overlappingHomeIds,
      overlappingAwayIds,
      validProposalState
    )).toBe(false);
  });

  it("allows either team's members to propose and rejects unrelated users", () => {
    expect(canProposeResult(
      "home-owner",
      homeMemberIds,
      awayMemberIds,
      validProposalState
    )).toBe(true);
    expect(canProposeResult(
      "away-mate",
      homeMemberIds,
      awayMemberIds,
      validProposalState
    )).toBe(true);
    expect(canProposeResult(
      "unrelated",
      homeMemberIds,
      awayMemberIds,
      validProposalState
    )).toBe(false);
  });

  it.each([
    ["home team is unassigned", { homeTeamId: null }],
    ["away team is unassigned", { awayTeamId: null }],
    ["stage is shotout", { stage: "shotout" }],
    ["status is completed", { status: "completed" }],
    ["winner is already present", { winnerTeamId: "home" }],
    ["a pending proposal exists", { hasPendingProposal: true }]
  ])("rejects proposals when %s", (_label, patch) => {
    expect(canProposeResult(
      "home-owner",
      homeMemberIds,
      awayMemberIds,
      { ...validProposalState, ...patch }
    )).toBe(false);
  });

  it("allows only the opposite team to resolve a home-team proposal", () => {
    expect(canResolveProposal(
      "away-owner",
      "home",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      pendingResolutionState
    )).toBe(true);
    for (const proposerTeamMember of ["home-owner", "home-mate"]) {
      expect(canResolveProposal(
        proposerTeamMember,
        "home",
        "home",
        "away",
        homeMemberIds,
        awayMemberIds,
        pendingResolutionState
      )).toBe(false);
    }
    expect(canResolveProposal(
      "unrelated",
      "home",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      pendingResolutionState
    )).toBe(false);
  });

  it("allows only the opposite team to resolve an away-team proposal", () => {
    expect(canResolveProposal(
      "home-owner",
      "away",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      pendingResolutionState
    )).toBe(true);
    expect(canResolveProposal(
      "away-mate",
      "away",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      pendingResolutionState
    )).toBe(false);
  });

  it.each([
    ["proposal is approved", { proposalStatus: "approved" }],
    ["proposal is rejected", { proposalStatus: "rejected" }],
    ["match is completed", { matchStatus: "completed" }],
    ["match already has a winner", { winnerTeamId: "home" }]
  ])("rejects resolution when %s", (_label, patch) => {
    expect(canResolveProposal(
      "away-owner",
      "home",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      { ...pendingResolutionState, ...patch }
    )).toBe(false);
  });

  it("rejects resolution when the proposal team is not part of the match", () => {
    expect(canResolveProposal(
      "away-owner",
      "other",
      "home",
      "away",
      homeMemberIds,
      awayMemberIds,
      pendingResolutionState
    )).toBe(false);
  });
});

describe("normalizeRejectionReason", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeRejectionReason("  risultato \n non\tcorretto  ")).toBe("risultato non corretto");
  });

  it("removes zero-width Unicode characters before validation", () => {
    expect(normalizeRejectionReason("  risultato\u200B\u200C \u200Dnon\uFEFF corretto  "))
      .toBe("risultato non corretto");
    expect(normalizeRejectionReason("a\u200Bb")).toBeNull();
  });

  it.each([
    ["word joiner", "\u2060"],
    ["left-to-right mark", "\u200E"],
    ["Mongolian vowel separator", "\u180E"]
  ])("removes Unicode format character %s", (_label, formatCharacter) => {
    expect(normalizeRejectionReason(`risultato${formatCharacter} non corretto`))
      .toBe("risultato non corretto");
  });

  it("removes mixed Unicode format characters throughout the text", () => {
    expect(normalizeRejectionReason(
      "\u2060  ri\u200Esul\u180Etato \u200B non\u200D cor\uFEFFr\u200Cetto \u2060 "
    )).toBe("risultato non corretto");
  });

  it("rejects normalized reasons outside 3-500 characters", () => {
    expect(normalizeRejectionReason(" a ")).toBeNull();
    expect(normalizeRejectionReason("x".repeat(501))).toBeNull();
  });

  it("accepts normalized boundary lengths", () => {
    expect(normalizeRejectionReason(" abc ")).toBe("abc");
    expect(normalizeRejectionReason(` ${"x".repeat(500)} `)).toBe("x".repeat(500));
    expect(normalizeRejectionReason("😀".repeat(500))).toBe("😀".repeat(500));
    expect(normalizeRejectionReason("😀".repeat(501))).toBeNull();
  });
});

describe("getOpponentNotificationRecipients", () => {
  const homeTeam = {
    id: "home",
    memberIds: ["home-owner", "", null, "home-owner"]
  };
  const awayTeam = {
    id: "away",
    memberIds: ["away-owner", "away-mate", undefined, " ", "away-owner"]
  };

  it("returns only valid deduplicated opponent member IDs", () => {
    expect(getOpponentNotificationRecipients("home", homeTeam, awayTeam)).toEqual([
      "away-owner",
      "away-mate"
    ]);
    expect(getOpponentNotificationRecipients("away", homeTeam, awayTeam)).toEqual([
      "home-owner"
    ]);
  });

  it("returns no recipients for a proposer team outside the match", () => {
    expect(getOpponentNotificationRecipients("other", homeTeam, awayTeam)).toEqual([]);
  });

  it("rejects padded non-canonical member IDs", () => {
    expect(getOpponentNotificationRecipients("home", homeTeam, {
      id: "away",
      memberIds: [" valid", "valid ", "valid", "\tvalid", "other"]
    })).toEqual(["valid", "other"]);
  });
});
