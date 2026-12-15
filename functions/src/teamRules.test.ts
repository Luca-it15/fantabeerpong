import { describe, expect, it } from "vitest";
import { decideTeamAfterLeave, normalizeTeamName } from "./teamRules.js";

describe("normalizeTeamName", () => {
  it("normalizes whitespace and casing for uniqueness", () => {
    expect(normalizeTeamName("  Purple   Cups ")).toBe("purple cups");
  });
});

describe("decideTeamAfterLeave", () => {
  it("transfers ownership to the remaining member", () => {
    expect(
      decideTeamAfterLeave({
        ownerId: "owner",
        memberIds: ["owner", "mate"],
        leavingUserId: "owner",
        usedInCompetition: false
      })
    ).toEqual({
      action: "keep",
      ownerId: "mate",
      memberIds: ["mate"]
    });
  });

  it("archives used teams and deletes unused teams when empty", () => {
    expect(
      decideTeamAfterLeave({
        ownerId: "owner",
        memberIds: ["owner"],
        leavingUserId: "owner",
        usedInCompetition: true
      })
    ).toEqual({ action: "archive" });
    expect(
      decideTeamAfterLeave({
        ownerId: "owner",
        memberIds: ["owner"],
        leavingUserId: "owner",
        usedInCompetition: false
      })
    ).toEqual({ action: "delete" });
  });
});
