export function canApproveLegacyLink(input: {
  requestStatus: string;
  legacyLinkedUserId: string | null;
  userLinkedLegacyPlayerId: string | null;
}) {
  return input.requestStatus === "pending"
    && !input.legacyLinkedUserId
    && !input.userLinkedLegacyPlayerId;
}
