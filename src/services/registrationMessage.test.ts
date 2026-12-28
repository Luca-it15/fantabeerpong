import { describe, expect, it } from "vitest";
import { announcement, registrations } from "./registrationMessage";
import type { Team } from "../types/domain";

function team(i: number): Team {
  return {
    id: String(i), name: "Team " + i, competitionId: "cup", playerIds: [], playerSummaries: [],
    groupId: null, memberIds: ["a","b"], status: "complete", registrationStatus: "confirmed",
    memberSnapshots: ["a","b"].map(userId => ({ userId, displayName:userId, legacyPlayerId:null, profileImageUrl:null })),
    confirmedAt: { toMillis: () => 100 - i }, createdAt: new Date(i+1).toISOString()
  };
}
const site = "https://example.org/";
const edition = { id:"cup", editionNumber:17, name:"Cup" };
function sample(count: number) {
  return registrations(edition, Array.from({length:count},(_,i) => team(i)), site);
}

describe("registration announcements", () => {
  it("counts all active entries in registration order regardless of payment or partner", () => {
    const solo = {...team(2),status:"recruiting" as const,registrationStatus:"pending" as const,memberIds:["a"],memberSnapshots:team(2).memberSnapshots!.slice(0,1)};
    const data = registrations(edition,[team(4),solo,
      {...team(3),registrationStatus:"pending"},{...team(1),status:"excluded"},
      {...team(0),competitionId:"old"},{...team(5),status:"archived"}],site);
    expect(data.list.map(t => t.id)).toEqual(["2","3","4"]);
    expect(data.count).toBe(3);
    expect(data.total).toBe("3 squadre iscritte");
    expect(data.list[0].players).toBe("a");
    expect(announcement(data,"2").text).toContain("Squadra in formazione");
    expect(announcement(data,"3").text).toContain("in attesa di conferma");
    expect(announcement(data,"4").text).not.toMatch(/NUOVA|🆕|in attesa/);
    expect(announcement(data).text).toContain("1. Team 2");
    expect(announcement(data).text).toContain("2. Team 3");
    expect(() => announcement(data,"1")).toThrow();
  });
  it("lets a pre-existing pair share without a motto or a capacity", () => {
    const data = registrations(edition,[team(0),team(1)],site);
    expect(announcement(data,"0").text).toContain("*Team 0* · Chi ci sfida?");
    expect(announcement(data,"0").text).not.toContain("Team 1");
  });
  it.each([0,1,5,32,50])("shows only real registration totals at %i", n => {
    const data = sample(n);
    const total = n + (n === 1 ? " squadra iscritta" : " squadre iscritte");
    expect(data.total).toBe(total);
    for (const id of n ? [undefined, "0"] : [undefined]) {
      const {text} = announcement(data,id);
      expect(text).toContain(total);
      expect(text).not.toMatch(/posti|ultima chiamata|🟩|⬜|\d+\/\d+/i);
    }
  });
  it("uses Italian singulars and no private fields", () => {
    const t = team(0);
    t.memberSnapshots![0].displayName = "a@example.org";
    t.motto = "Vinciamo! +39 333 123 4567";
    t.imageUrl = "https://example.org/private";
    const data = registrations(edition,[t],site);
    const msg = announcement(data,"0");
    expect(msg.text).toContain("1 squadra iscritta");
    expect(msg.text).toContain("Vinciamo!");
    expect(msg.text).not.toMatch(/@|333|private/);
    expect(new URL(msg.href).searchParams.get("text")).toBe(msg.text);
  });
  it("keeps the challenge short and the full list available for admin copy", () => {
    const data = sample(350);
    const msg = announcement(data,"349");
    expect(msg.text.split("\n").length).toBeLessThanOrEqual(5);
    expect(msg.text).not.toContain("349. Team 348");
    expect(announcement(data).text).toContain("349. Team 348");
    expect(announcement(data).href.length).toBeLessThanOrEqual(4000);
    expect(msg.href.length).toBeLessThanOrEqual(4000);
    expect(decodeURIComponent(msg.href)).toContain("*Team 349*");
    expect(decodeURIComponent(msg.href)).toContain(site+"#iscrizioni");
  });
});
