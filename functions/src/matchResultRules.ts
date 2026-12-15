export type ResultInput = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
};

export type ResultValidationCode =
  | "match/invalid-score"
  | "match/tied-score"
  | "match/invalid-winner"
  | "match/winner-score-mismatch";

export type MatchTeamSide = "home" | "away";

export type MatchProposalState = {
  homeTeamId: string | null | undefined;
  awayTeamId: string | null | undefined;
  stage: string;
  status: string;
  winnerTeamId: string | null | undefined;
  hasPendingProposal: boolean;
};

export type ProposalResolutionState = {
  proposalStatus: string;
  matchStatus: string;
  winnerTeamId: string | null | undefined;
};

export type NotificationTeam = {
  id: string;
  memberIds?: Array<string | null | undefined>;
};

export function validateOfficialResultInput(
  input: ResultInput
): ResultValidationCode | undefined {
  if (
    !Number.isInteger(input.homeScore)
    || input.homeScore < 0
    || !Number.isInteger(input.awayScore)
    || input.awayScore < 0
  ) {
    return "match/invalid-score";
  }

  if (input.homeScore === input.awayScore) {
    return "match/tied-score";
  }

  if (
    input.winnerTeamId !== input.homeTeamId
    && input.winnerTeamId !== input.awayTeamId
  ) {
    return "match/invalid-winner";
  }

  const winnerHasHigherScore =
    input.winnerTeamId === input.homeTeamId
      ? input.homeScore > input.awayScore
      : input.awayScore > input.homeScore;

  return winnerHasHigherScore ? undefined : "match/winner-score-mismatch";
}

export function getUserTeamForMatch(
  userId: string,
  homeMemberIds: readonly string[],
  awayMemberIds: readonly string[]
): MatchTeamSide | null {
  const isHomeMember = homeMemberIds.includes(userId);
  const isAwayMember = awayMemberIds.includes(userId);
  if (isHomeMember === isAwayMember) return null;
  if (isHomeMember) return "home";
  if (isAwayMember) return "away";
  return null;
}

export function canProposeResult(
  userId: string,
  homeMemberIds: readonly string[],
  awayMemberIds: readonly string[],
  match: MatchProposalState
): boolean {
  if (
    !match.homeTeamId
    || !match.awayTeamId
    || match.stage === "shotout"
    || match.status === "completed"
    || Boolean(match.winnerTeamId)
    || match.hasPendingProposal
  ) {
    return false;
  }

  return getUserTeamForMatch(userId, homeMemberIds, awayMemberIds) !== null;
}

export function canResolveProposal(
  userId: string,
  proposerTeamId: string,
  homeTeamId: string,
  awayTeamId: string,
  homeMemberIds: readonly string[],
  awayMemberIds: readonly string[],
  state: ProposalResolutionState
): boolean {
  if (
    state.proposalStatus !== "pending"
    || state.matchStatus === "completed"
    || Boolean(state.winnerTeamId)
  ) {
    return false;
  }

  if (proposerTeamId === homeTeamId) {
    return !homeMemberIds.includes(userId) && awayMemberIds.includes(userId);
  }
  if (proposerTeamId === awayTeamId) {
    return !awayMemberIds.includes(userId) && homeMemberIds.includes(userId);
  }
  return false;
}

export function normalizeRejectionReason(reason: string): string | null {
  const normalized = reason
    .replace(/\p{Cf}/gu, "")
    .trim()
    .replace(/\s+/g, " ");
  const length = [...normalized].length;
  return length >= 3 && length <= 500 ? normalized : null;
}

export function getOpponentNotificationRecipients(
  proposerTeamId: string,
  homeTeam: NotificationTeam,
  awayTeam: NotificationTeam
): string[] {
  const opponentMemberIds =
    proposerTeamId === homeTeam.id
      ? awayTeam.memberIds
      : proposerTeamId === awayTeam.id
        ? homeTeam.memberIds
        : undefined;

  return [
    ...new Set(
      (opponentMemberIds ?? []).filter(
        (memberId): memberId is string =>
          typeof memberId === "string"
          && memberId.length > 0
          && memberId === memberId.trim()
      )
    )
  ];
}
