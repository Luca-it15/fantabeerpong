import type { Team } from "../../types/domain";
import type { ParticipationType } from "../../types/auth";
import { userBelongsToTeam } from "../matches/myMatches";

export function findEditionTeam(
  teams: Team[], competitionId: string | null, uid: string, linkedPlayerId?: string | null
) {
  if (!competitionId) return undefined;
  return teams.find((team) =>
    team.competitionId === competitionId && team.status !== "archived" && team.status !== "excluded"
    && (team.ownerId === uid || userBelongsToTeam(uid, linkedPlayerId, team))
  );
}

export function loginDestination(input: {
  participation: ParticipationType | null;
  hasInvite: boolean;
  hasTeam: boolean;
  hasEdition: boolean;
}) {
  if (input.hasInvite) return input.participation === "player" ? "team" : "settings";
  return input.participation === "player" && input.hasEdition && !input.hasTeam ? "team" : "tournament";
}
