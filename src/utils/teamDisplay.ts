import type { Team } from "../types/domain";
import { formatPeopleList } from "./text";

export function teamRosterText(team: Team) {
  return team.playerSummaries.length > 0 ? formatPeopleList(team.playerSummaries.map((player) => player.label)) : "Giocatori non assegnati";
}
