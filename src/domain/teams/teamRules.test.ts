import { describe, expect, it } from "vitest";
import {
  buildTeamExclusionPlan,
  buildTeamNameReservationKey,
  canExcludeTeam,
  getEligibleCompetitionTeams,
  getTeamAfterMemberLeaves,
  normalizeTeamName,
  validateTeamShape
} from "./teamRules";
import type { PlayerTeam } from "../../types/teams";

function buildTeam(overrides: Partial<PlayerTeam> = {}): PlayerTeam {
  return {
    id: "team-1",
    competitionId: "edition-11",
    name: "Purple Cups",
    nameNormalized: "purple cups",
    imageUrl: null,
    ownerId: "owner",
    memberIds: ["owner", "mate"],
    memberSnapshots: [
      { userId: "owner", legacyPlayerId: null, displayName: "Owner", profileImageUrl: null },
      { userId: "mate", legacyPlayerId: null, displayName: "Mate", profileImageUrl: null }
    ],
    status: "complete",
    registrationStatus: "confirmed",
    usedInCompetition: false,
    archivedAt: null,
    ...overrides
  };
}

describe("validateTeamShape", () => {
  it("accepts recruiting teams with one member and complete teams with two", () => {
    expect(validateTeamShape(buildTeam())).toEqual([]);
    expect(
      validateTeamShape(
        buildTeam({
          memberIds: ["owner"],
          status: "recruiting"
        })
      )
    ).toEqual([]);
  });

  it("rejects an owner outside the members and teams with more than two members", () => {
    expect(
      validateTeamShape(
        buildTeam({
          ownerId: "outsider",
          memberIds: ["one", "two", "three"]
        })
      )
    ).toEqual(
      expect.arrayContaining(["team/owner-not-member", "team/too-many-members"])
    );
  });
});

describe("getTeamAfterMemberLeaves", () => {
  it("transfers ownership to the teammate when the owner leaves", () => {
    expect(getTeamAfterMemberLeaves(buildTeam(), "owner")).toEqual({
      action: "keep",
      ownerId: "mate",
      memberIds: ["mate"],
      status: "recruiting"
    });
  });

  it("deletes an unused team when its last member leaves", () => {
    expect(
      getTeamAfterMemberLeaves(
        buildTeam({
          memberIds: ["owner"],
          status: "recruiting",
          usedInCompetition: false
        }),
        "owner"
      )
    ).toEqual({ action: "delete" });
  });

  it("archives a used team when its last member leaves", () => {
    expect(
      getTeamAfterMemberLeaves(
        buildTeam({
          memberIds: ["owner"],
          status: "recruiting",
          usedInCompetition: true
        }),
        "owner"
      )
    ).toEqual({ action: "archive" });
  });
});

describe("team name reservations", () => {
  it("normalizes case and repeated whitespace for competition-scoped uniqueness", () => {
    expect(normalizeTeamName("  Purple   Cups ")).toBe("purple cups");
    expect(normalizeTeamName("PURPLE cups")).toBe("purple cups");
  });

  it("builds a deterministic Firestore-safe reservation key", () => {
    const key = buildTeamNameReservationKey("Gli Amici / Roma");

    expect(key).toBe(buildTeamNameReservationKey(" gli amici / ROMA "));
    expect(key).not.toContain("/");
    expect(key.length).toBeGreaterThan(10);
  });
});

describe("getEligibleCompetitionTeams", () => {
  it("keeps only complete two-user teams from the active competition", () => {
    const teams = [
      buildTeam(),
      buildTeam({ id: "unverified", registrationStatus: undefined }),
      buildTeam({ id: "pending", registrationStatus: "pending" }),
      buildTeam({ id: "old", competitionId: "edition-10" }),
      buildTeam({ id: "legacy", competitionId: "" }),
      buildTeam({ id: "recruiting", status: "recruiting", memberIds: ["owner"] }),
      buildTeam({ id: "archived", status: "archived" }),
      buildTeam({ id: "excluded", status: "excluded" }),
      buildTeam({
        id: "legacy-member",
        memberSnapshots: [
          { userId: "owner", legacyPlayerId: null, displayName: "Owner", profileImageUrl: null },
          { userId: null, legacyPlayerId: "legacy-1", displayName: "Legacy", profileImageUrl: null }
        ]
      })
    ];

    expect(getEligibleCompetitionTeams(teams, "edition-11").map((team) => team.id)).toEqual(["team-1"]);
  });
});

describe("canExcludeTeam", () => {
  const validInput = {
    competitionStage: "setup" as const,
    matchCount: 0,
    teamCompetitionId: "edition-11",
    activeCompetitionId: "edition-11",
    teamStatus: "complete" as const
  };

  it("allows exclusion before schedule generation", () => {
    expect(canExcludeTeam(validInput)).toEqual({ allowed: true, reason: null });
  });

  it("blocks exclusion after schedule generation or for another edition", () => {
    expect(canExcludeTeam({ ...validInput, matchCount: 1 })).toEqual({
      allowed: false,
      reason: "team/schedule-generated"
    });
    expect(canExcludeTeam({ ...validInput, teamCompetitionId: "edition-10" })).toEqual({
      allowed: false,
      reason: "team/wrong-competition"
    });
  });

  it("blocks teams that are already unavailable", () => {
    expect(canExcludeTeam({ ...validInput, teamStatus: "excluded" })).toEqual({
      allowed: false,
      reason: "team/already-unavailable"
    });
    expect(canExcludeTeam({ ...validInput, competitionStage: "groups" })).toEqual({
      allowed: false,
      reason: "team/competition-started"
    });
  });
});

describe("buildTeamExclusionPlan", () => {
  it("releases both members and expires requests tied to the team or released users", () => {
    expect(buildTeamExclusionPlan({
      team: buildTeam(),
      competitionTeamIds: ["team-1", "team-2"],
      requests: [
        { id: "by-team", teamId: "team-1", requesterId: "other", status: "pending" },
        { id: "by-owner", teamId: "team-2", requesterId: "owner", status: "pending" },
        { id: "by-mate", teamId: "team-3", requesterId: "mate", status: "pending" },
        { id: "resolved", teamId: "team-1", requesterId: "other", status: "rejected" }
      ]
    })).toEqual({
      formerMemberIds: ["owner", "mate"],
      formerMemberSnapshots: buildTeam().memberSnapshots,
      nextCompetitionTeamIds: ["team-2"],
      requestIdsToExpire: ["by-team", "by-owner", "by-mate"]
    });
  });
});
