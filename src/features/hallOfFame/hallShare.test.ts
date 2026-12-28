import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { HallOfFameSnapshot } from "../../types/domain";
import { HallOfFamePage } from "./HallOfFamePage";
import { hallShareUrl } from "./hallShare";

const origin = "https://example.com";
const edition: HallOfFameSnapshot = {
  id: "cup&1", competitionId: "1", competitionName: "Coppa d’estate", editionNumber: 1, completedAt: null,
  beerPongPodium: ["Luppolo & Co", "Birra"].map(name => ({
    placement: 3, team: { id: name, name, imageUrl: null, players: [] }
  })),
  fantasyPodium: [{ placement: 1, ownerId: "private-id", displayName: "Sara", points: 120, captainTeam: null, picks: [] }]
};
it("shares both podiums, keeps ties and links to the correct environment", () => {
  const url = new URL(hallShareUrl(edition, origin));
  expect(url.hostname).toBe("wa.me");
  const text = url.searchParams.get("text")!;
  expect(text).toContain("🥉 Luppolo & Co\n🥉 Birra");
  expect(text).toContain("🥇 Sara · 120 punti");
  expect(text).not.toContain("private-id");
  expect(text).toContain(origin + "/?hall=cup%261");
});
it("shows the shared edition first without duplicating it", () => {
  const html = renderToStaticMarkup(createElement(HallOfFamePage, {
    snapshots: [{...edition, id: "2", competitionName: "Seconda"}, edition],
    origin, sharedId: edition.id, failed: false, onRetry() {}
  }));
  expect(html.indexOf("Coppa d’estate")).toBeLessThan(html.indexOf("Seconda"));
  expect(html.match(/hall-whatsapp/g)).toHaveLength(2);
});
