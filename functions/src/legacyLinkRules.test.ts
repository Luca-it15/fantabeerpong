import { describe, expect, it } from "vitest";
import { canApproveLegacyLink } from "./legacyLinkRules.js";

describe("canApproveLegacyLink", () => {
  it("allows only pending requests for unlinked players and users", () => {
    expect(canApproveLegacyLink({
      requestStatus: "pending",
      legacyLinkedUserId: null,
      userLinkedLegacyPlayerId: null
    })).toBe(true);
    expect(canApproveLegacyLink({
      requestStatus: "approved",
      legacyLinkedUserId: null,
      userLinkedLegacyPlayerId: null
    })).toBe(false);
    expect(canApproveLegacyLink({
      requestStatus: "pending",
      legacyLinkedUserId: "other",
      userLinkedLegacyPlayerId: null
    })).toBe(false);
  });
});
