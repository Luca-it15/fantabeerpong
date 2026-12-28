import type { HallOfFameSnapshot } from "../../types/domain";

const medals = ["🥇", "🥈", "🥉"];

export function hallShareUrl(edition: HallOfFameSnapshot, origin: string) {
  const link = new URL("/", origin);
  link.searchParams.set("hall", edition.id);
  const title = edition.competitionName.trim() || edition.editionNumber + "ª edizione";
  const lines = ["🏆 *Hall of Fame · " + title + "*", "Chi ha fatto centro al tavolo e chi ha scelto la formazione migliore? 🍻"];
  if (edition.beerPongPodium.length) {
    lines.push("", "*Beer Pong*", ...edition.beerPongPodium.map(({ placement, team }) =>
      medals[placement - 1] + " " + team.name));
  }
  if (edition.fantasyPodium.length) {
    lines.push("", "*Fanta Beer Pong*", ...edition.fantasyPodium.map(({ placement, displayName, points }) =>
      medals[placement - 1] + " " + displayName + " · " + points + (points === 1 ? " punto" : " punti")));
  }
  lines.push("", "Complimenti a chi è salito sul podio! 👏", "Apri la Hall of Fame nell’app 👇", link.href);
  return "https://wa.me/?text=" + encodeURIComponent(lines.join("\n"));
}
