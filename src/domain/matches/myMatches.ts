import type { AppUser, Match, Team } from "../../types/domain";
import type {
  MatchNotification,
  MatchResultHistory,
  MatchResultProposal,
  MatchWithResultState,
  MyMatchRow
} from "../../types/matchResults";

type AuthUser = { uid: string } | null | undefined;
type Profile = Pick<AppUser, "uid" | "participationType" | "linkedLegacyPlayerId">;
type TeamForMembership = Pick<
  Team,
  "id" | "status" | "memberIds" | "memberSnapshots" | "playerIds"
>;

function userBelongsToTeam(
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

export function canShowMyMatchesTab(
  user: AuthUser,
  profile: Profile | null | undefined,
  team: TeamForMembership | null | undefined,
  calendar: readonly Match[]
): boolean {
  if (
    !user
    || !profile
    || profile.participationType !== "player"
    || !team
    || team.status !== "complete"
    || !userBelongsToTeam(user.uid, profile.linkedLegacyPlayerId, team)
  ) {
    return false;
  }

  return calendar.some((match) => (
    Boolean(match.homeTeamId)
    && Boolean(match.awayTeamId)
    && (match.homeTeamId === team.id || match.awayTeamId === team.id)
  ));
}

export type BuildMyMatchRowsInput = {
  matches: readonly MatchWithResultState[];
  proposals: readonly MatchResultProposal[];
  history: readonly MatchResultHistory[];
  notifications: readonly MatchNotification[];
  teamId: string;
  currentUserId: string;
  liveMatchIds?: ReadonlySet<string>;
};

function sortNewestFirst<T>(items: T[], getDate: (item: T) => string): T[] {
  return items.sort((left, right) => getDate(right).localeCompare(getDate(left)));
}

export function buildMyMatchRows({
  matches,
  proposals,
  history,
  notifications,
  teamId,
  currentUserId,
  liveMatchIds
}: BuildMyMatchRowsInput): MyMatchRow[] {
  return matches
    .filter((match) => (
      Boolean(match.homeTeamId)
      && Boolean(match.awayTeamId)
      && (match.homeTeamId === teamId || match.awayTeamId === teamId)
    ))
    .map((match): MyMatchRow => {
      const matchProposals = proposals.filter((proposal) => (
        proposal.matchId === match.id
        && proposal.homeTeamId === match.homeTeamId
        && proposal.awayTeamId === match.awayTeamId
      ));
      const activeProposal = match.activeResultProposalId
        ? matchProposals.find((proposal) => (
          proposal.id === match.activeResultProposalId
          && proposal.status === "pending"
        )) ?? null
        : null;
      const isOfficial = match.status === "completed";
      const isOpponentProposal = Boolean(
        activeProposal
        && activeProposal.proposerTeamId !== teamId
        && activeProposal.proposerUserId !== currentUserId
      );
      const filter = isOfficial
        ? "completed"
        : isOpponentProposal
          ? "approve"
          : "play";
      const state = isOfficial
        ? "completed"
        : isOpponentProposal
          ? "approval-required"
          : activeProposal?.proposerTeamId === teamId
            ? "waiting-opponent"
            : "proposable";
      const canApprove = filter === "approve" && activeProposal?.status === "pending";
      const proposalHistory = sortNewestFirst(
        matchProposals.filter((proposal) => proposal.status !== "pending"),
        (proposal) => proposal.resolvedAt ?? proposal.createdAt
      );

      return {
        match,
        teamId,
        opponentTeamId: match.homeTeamId === teamId
          ? match.awayTeamId!
          : match.homeTeamId!,
        opponentTeamName: match.homeTeamId === teamId
          ? match.awayTeamName
          : match.homeTeamName,
        filter,
        state,
        activeProposal,
        proposalHistory,
        rejectedHistory: proposalHistory.filter(
          (proposal) => proposal.status === "rejected"
        ),
        resultHistory: sortNewestFirst(
          history.filter((entry) => entry.matchId === match.id),
          (entry) => entry.changedAt
        ),
        notifications: sortNewestFirst(
          notifications.filter((item) => item.matchId === match.id),
          (item) => item.createdAt
        ),
        canPropose: !isOfficial && !activeProposal && (liveMatchIds?.has(match.id) ?? true),
        canApprove,
        canReject: canApprove
      };
    });
}

export function countPendingApprovals(rows: readonly MyMatchRow[]): number {
  return rows.filter((row) => (
    row.filter === "approve"
    && row.canApprove
    && row.activeProposal?.status === "pending"
  )).length;
}
