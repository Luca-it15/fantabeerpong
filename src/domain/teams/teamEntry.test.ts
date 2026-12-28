import { describe, expect, it } from "vitest";
import type { Team } from "../../types/domain";
import { findEditionTeam, loginDestination } from "./teamEntry";

const team: Team = {
  id: "blue", competitionId: "12", name: "Blu", groupId: null, playerIds: [], playerSummaries: [],
  ownerId: "first", memberIds: ["first", "second"], registrationStatus: "pending", status: "complete"
};
const player = { participation: "player", hasInvite: false, hasEdition: true, hasTeam: false } as const;

describe("current edition entry", () => {
  it("recognizes both players even before fee confirmation", () => {
    for (const id of ["first", "second"]) expect(findEditionTeam([team], "12", id)).toBe(team);
    expect(findEditionTeam([{ ...team, status: "recruiting", memberIds: ["first"] }], "12", "first")).toBeTruthy();
    expect(findEditionTeam([team], "12", "new", "second")).toBe(team);
  });
  it("ignores old, archived, excluded and unrelated teams", () => {
    expect(findEditionTeam([team], "13", "first")).toBeUndefined();
    expect(findEditionTeam([team], "12", "other")).toBeUndefined();
    for (const status of ["archived", "excluded"] as const) {
      expect(findEditionTeam([{ ...team, status }], "12", "first")).toBeUndefined();
    }
  });
  it("opens registration only for players without a current team", () => {
    expect(loginDestination(player)).toBe("team");
    expect(loginDestination({ ...player, hasEdition: false })).toBe("tournament");
    expect(loginDestination({ ...player, hasTeam: true })).toBe("tournament");
    expect(loginDestination({ ...player, participation: "viewer" })).toBe("tournament");
  });
  it("preserves invitation handling", () => {
    expect(loginDestination({ ...player, hasInvite: true, hasTeam: true })).toBe("team");
    expect(loginDestination({ ...player, hasInvite: true, participation: "viewer" })).toBe("settings");
  });
});
