import type { AppUser, Match, Team, TournamentSettings } from "../../types/domain";
import type { MyMatchRow } from "../../types/matchResults";

type AuthUser = { uid: string } | null | undefined;
type Profile = Pick<AppUser, "uid" | "participationType" | "linkedLegacyPlayerId">;
type TeamForMembership = Pick<
  Team,
  "id" | "status" | "memberIds" | "memberSnapshots" | "playerIds"
>;

export function userBelongsToTeam(
  userId: string,
  linkedLegacyPlayerId: string | null | undefined,
  team: TeamForMembership
): boolean {
  const identities = new Set(
    [userId, linkedLegacyPlayerId].filter(
      (identity): identity is string => Boolean(identity)
    )
  );
  const directIds = [
    ...(team.memberIds ?? []),
    ...(team.playerIds ?? [])
  ];
  return directIds.some((identity) => identities.has(identity))
    || (team.memberSnapshots ?? []).some((member) => (
      Boolean(member.userId && identities.has(member.userId))
      || Boolean(member.legacyPlayerId && identities.has(member.legacyPlayerId))
    ));
}

function isTeamMatch(match: Match, teamId: string) {
  if (match.status === "bye") return false;
  if (match.stage === "shotout" && !match.awayTeamId) return match.homeTeamId === teamId;
  return Boolean(match.homeTeamId && match.awayTeamId)
    && (match.homeTeamId === teamId || match.awayTeamId === teamId);
}

export function canShowMyMatchesTab(
  user: AuthUser,
  profile: Profile | null | undefined,
  team: TeamForMembership | null | undefined,
  calendar: readonly Match[],
  hasQualification = false
): boolean {
  if (
    !user
    || !profile
    || profile.participationType !== "player"
    || !team
    || (team.status !== "complete" && team.status !== "recruiting")
    || !userBelongsToTeam(user.uid, profile.linkedLegacyPlayerId, team)
  ) {
    return false;
  }

  return hasQualification || calendar.some((match) => isTeamMatch(match, team.id));
}

export function buildMyMatchRows(matches: readonly Match[], teamId: string | undefined, liveIds: ReadonlySet<string>): MyMatchRow[] {
  if (!teamId) return [];
  return matches
    .filter(match => isTeamMatch(match, teamId))
    .map(match => ({
      match, teamId,
      state: match.status === "completed" ? "completed" : liveIds.has(match.id) ? "live" : "scheduled"
    }));
}

type QualificationSettings = Pick<TournamentSettings, "format" | "doubleQualification" | "doubleShootout" |
  "shootoutAttempts" | "qualificationScores" | "leagueDraws">;

export function personalQualification(settings: QualificationSettings | null | undefined, teamId?: string) {
  if (!settings || !teamId) return null;
  if (settings.doubleQualification || settings.doubleShootout) {
    const { first, second } = settings.shootoutAttempts?.[teamId] ?? {};
    return {
      first, second,
      total: first != null && second != null ? first + second : undefined,
      draw: settings.doubleQualification ? settings.leagueDraws?.[teamId] : undefined
    };
  }
  return settings.format === "groups" ? { total: settings.qualificationScores[teamId] } : null;
}
