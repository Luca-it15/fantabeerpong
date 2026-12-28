import { expect, it } from "vitest";
import { participations } from "./participations";
import { getDefaultSettings } from "../tournament/groups";
import { normalizeTeamData } from "../../services/mappers/tournamentMappers";

const old = normalizeTeamData("blue", { name: "Blu", playerIds: ["old", "b"], players: ["Luca", "Bruno"] });
const current = normalizeTeamData("red", { name: "Rossi", competitionId: "12", status: "complete",
  memberSnapshots: [{ userId: "me", legacyPlayerId: "old", displayName: "Luca" }, { userId: "a", displayName: "Anna" }] });
const input = { uid: "me", legacyId: "old", activeId: "12", teams: [old, current], players: [], memberships: [],
  editions: ["10", "12"].map(id => ({ ...getDefaultSettings(), id, name: id + "ª edizione",
    teamIds: id === "10" ? ["blue"] : [], archivedAt: id === "10" ? "past" : null })) };
const membership = { id: "m", userId: "me", teamId: "red", competitionId: "12", teammateIds: ["a"] };

it("merges account and historical rosters without counting a membership twice", () => {
  const rows = participations({ ...input, memberships: [membership] });
  expect(rows).toMatchObject([
    { active: true, teammates: ["Anna"], teamName: "Rossi" },
    { active: false, teammates: ["Bruno"], teamName: "Blu" }
  ]);
});
it("does not match by display name or by a team link alone", () => {
  expect(participations({ ...input, legacyId: null }).map(row => row.teamName)).toEqual(["Rossi"]);
});
it("keeps a removed team without displaying internal teammate IDs", () => {
  expect(participations({ ...input, teams: [], memberships: [{ ...membership, teamName: "Rossi", endedAt: "past" }] }))
    .toMatchObject([{ teamName: "Rossi", active: false, teammates: [] }]);
});
it("keeps the original teammate after leaving", () => {
  const ended = { ...membership, endedAt: "past", teammateSnapshots: [
    { userId: "c", legacyPlayerId: null, displayName: "Carlo", profileImageUrl: null }
  ] };
  expect(participations({ ...input, memberships: [ended] }).find(row => row.teamName === "Rossi"))
    .toMatchObject({ active: false, teammates: ["Carlo"] });
});
