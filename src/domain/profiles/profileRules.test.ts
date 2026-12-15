import { describe, expect, it } from "vitest";
import {
  buildAuthProfileWrite,
  buildExistingAuthProfileUpdates,
  buildOnboardingProfileUpdates,
  canChangeParticipationType,
  deriveAuthCapabilities,
  getPostParticipationNavigation,
  runWithPostParticipationNavigation
} from "./profileRules";

describe("canChangeParticipationType", () => {
  it("blocks a player from becoming a viewer while assigned to an active team", () => {
    expect(
      canChangeParticipationType({
        currentType: "player",
        nextType: "viewer",
        activeTeamId: "team-1",
        hasPendingTeamRequest: false
      })
    ).toEqual({
      allowed: false,
      reason: "profile/must-leave-team"
    });
  });

  it("blocks a player from becoming a viewer while a team request is pending", () => {
    expect(
      canChangeParticipationType({
        currentType: "player",
        nextType: "viewer",
        activeTeamId: null,
        hasPendingTeamRequest: true
      })
    ).toEqual({
      allowed: false,
      reason: "profile/must-cancel-team-request"
    });
  });

  it("allows viewers to become players", () => {
    expect(
      canChangeParticipationType({
        currentType: "viewer",
        nextType: "player",
        activeTeamId: null,
        hasPendingTeamRequest: false
      })
    ).toEqual({ allowed: true, reason: null });
  });
});

describe("deriveAuthCapabilities", () => {
  it("allows password changes only when the password provider is linked", () => {
    expect(deriveAuthCapabilities(["google.com"])).toEqual({
      providers: ["google.com"],
      canChangePassword: false
    });
    expect(deriveAuthCapabilities(["password", "google.com"])).toEqual({
      providers: ["password", "google.com"],
      canChangePassword: true
    });
  });
});

describe("buildOnboardingProfileUpdates", () => {
  it("builds private and public profile updates for the selected participation type", () => {
    expect(buildOnboardingProfileUpdates({
      uid: "u1",
      email: "user@example.com",
      username: "  Mario   Rossi ",
      participationType: "player"
    })).toEqual({
      username: "Mario Rossi",
      privateProfile: {
        uid: "u1",
        email: "user@example.com",
        username: "Mario Rossi",
        usernameNormalized: "mario rossi",
        displayName: "Mario Rossi",
        participationType: "player",
        onboardingCompleted: true
      },
      publicProfile: {
        uid: "u1",
        username: "Mario Rossi",
        participationType: "player"
      }
    });
  });

  it("rejects invalid usernames", () => {
    expect(() => buildOnboardingProfileUpdates({
      uid: "u1",
      email: "user@example.com",
      username: "ab",
      participationType: "viewer"
    })).toThrow("da 3 a 32");
  });
});

describe("buildExistingAuthProfileUpdates", () => {
  it("does not overwrite onboarding state with values read before onboarding completed", () => {
    const updates = buildExistingAuthProfileUpdates({
      uid: "u1",
      email: "user@example.com",
      username: "Mario Rossi",
      securityRole: "user",
      role: "player",
      profileImageUrl: null,
      authProviders: ["password"],
      canChangePassword: true
    });

    expect(updates).not.toHaveProperty("participationType");
    expect(updates).not.toHaveProperty("onboardingCompleted");
  });
});

describe("buildAuthProfileWrite", () => {
  it("does not restore onboarding defaults when a concurrent signup has already completed onboarding", () => {
    const updates = buildAuthProfileWrite({
      profileExists: true,
      identity: {
        uid: "u1",
        email: "user@example.com",
        username: "Mario Rossi",
        securityRole: "user",
        role: "player",
        profileImageUrl: null,
        authProviders: ["password"],
        canChangePassword: true
      }
    });

    expect(updates).not.toHaveProperty("participationType");
    expect(updates).not.toHaveProperty("onboardingCompleted");
  });
});

describe("getPostParticipationNavigation", () => {
  it("opens the team page when onboarding or switching to player", () => {
    expect(getPostParticipationNavigation("player")).toBe("team");
  });

  it("returns to the tournament for viewers", () => {
    expect(getPostParticipationNavigation("viewer")).toBe("tournament");
  });
});

describe("runWithPostParticipationNavigation", () => {
  it("publishes the destination before the profile update completes", async () => {
    const values = new Map<string, string>();
    const storage = {
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    };

    await runWithPostParticipationNavigation(storage, "team", async () => {
      expect(values.get("post-participation-navigation")).toBe("team");
    });
  });

  it("removes a stale destination when the profile update fails", async () => {
    const values = new Map<string, string>();
    const storage = {
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    };

    await expect(runWithPostParticipationNavigation(storage, "team", async () => {
      throw new Error("write failed");
    })).rejects.toThrow("write failed");

    expect(values.has("post-participation-navigation")).toBe(false);
  });
});
