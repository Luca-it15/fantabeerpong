export function normalizeTeamName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("it");
}

export function decideTeamAfterLeave(input: {
  ownerId: string;
  memberIds: string[];
  leavingUserId: string;
  usedInCompetition: boolean;
}):
  | { action: "delete" }
  | { action: "archive" }
  | { action: "keep"; ownerId: string; memberIds: string[] } {
  const memberIds = input.memberIds.filter((memberId) => memberId !== input.leavingUserId);

  if (memberIds.length === 0) {
    return input.usedInCompetition ? { action: "archive" } : { action: "delete" };
  }

  return {
    action: "keep",
    ownerId: input.ownerId === input.leavingUserId ? memberIds[0] : input.ownerId,
    memberIds
  };
}
