import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const rules = readFileSync(new URL("../../../firestore.rules", import.meta.url), "utf8");
const teamService = readFileSync(new URL("../../services/teamService.ts", import.meta.url), "utf8");
const firestoreIndexes = JSON.parse(
  readFileSync(new URL("../../../firestore.indexes.json", import.meta.url), "utf8")
) as {
  indexes: Array<{
    collectionGroup: string;
    fields: Array<{ fieldPath: string }>;
  }>;
};

// Textual coverage only: this project does not include Firestore Rules emulator test dependencies.
describe("teamJoinRequests Firestore rules", () => {
  it("allows a player to get their deterministic request before it exists", () => {
    expect(rules).toContain(
      'allow get: if isAdmin() || isOwnTeamJoinRequestId(requestId)'
    );
  });

  it("allows an actual team owner to read a pending join candidate profile", () => {
    const helperBlock = rules.slice(
      rules.indexOf("function canTeamOwnerReadJoinCandidate(userId)"),
      rules.indexOf("function matchParticipant(competitionId, matchId)")
    );

    expect(rules).toContain("function canTeamOwnerReadJoinCandidate(userId)");
    expect(helperBlock).toContain('joinRequest.data.status == "pending"');
    expect(helperBlock).toContain("joinRequest.data.requesterId == userId");
    expect(helperBlock).toContain("joinRequest.data.ownerId == request.auth.uid");
    expect(helperBlock).toContain(
      "get(/databases/$(database)/documents/teams/$(joinRequest.data.teamId)).data.ownerId == request.auth.uid"
    );
    expect(rules).toContain(
      "allow read: if isAdmin() || isSelf(userId) || canTeamOwnerReadJoinCandidate(userId);"
    );
  });

  it("limits owner cleanup to requests owned by the acting user", () => {
    const cleanupBlock = teamService.slice(
      teamService.indexOf("if (acceptedTeamId)"),
      teamService.indexOf("return { ok: true as const };", teamService.indexOf("if (acceptedTeamId)"))
    );

    expect(cleanupBlock).toContain('where("teamId", "==", acceptedTeamId)');
    expect(cleanupBlock).toContain('where("ownerId", "==", uid)');
    expect(cleanupBlock).toContain('where("status", "==", "pending")');
  });

  it("allows request resolution by either an admin or the request owner", () => {
    const resolveBlock = teamService.slice(
      teamService.indexOf("async resolveRequest"),
      teamService.indexOf("async leave()")
    );

    expect(resolveBlock).toContain(
      'actor?.securityRole === "admin" || actor?.role === "admin"'
    );
    expect(resolveBlock).toContain("request.ownerId !== uid && !isAdmin");
    expect(resolveBlock).toContain("resolvedAsAdmin");
    expect(rules).toContain("allow create: if isAdmin() || (");
  });

  it("defines the composite index required by owner cleanup", () => {
    expect(firestoreIndexes.indexes).toContainEqual(
      expect.objectContaining({
        collectionGroup: "teamJoinRequests",
        fields: [
          expect.objectContaining({ fieldPath: "teamId" }),
          expect.objectContaining({ fieldPath: "ownerId" }),
          expect.objectContaining({ fieldPath: "status" })
        ]
      })
    );
  });

  it("reserves excluded-team writes and cleanup operations for admins", () => {
    expect(rules).toContain(
      'request.resource.data.status == "excluded" && isAdmin()'
    );
    expect(rules).toContain(
      "allow update: if isAdmin() || ("
    );
    expect(rules).toContain(
      "allow delete: if isAdmin() || ("
    );
  });

  it("does not give admins a separate manual team creation path", () => {
    const teamsBlock = rules.slice(
      rules.indexOf("match /teams/{teamId}"),
      rules.indexOf("match /teamJoinRequests/{requestId}")
    );

    expect(teamsBlock).not.toContain("allow create: if isAdmin() || (");
  });

  it("allows legacy password profiles with missing protected fields to update safely", () => {
    expect(rules).toContain('"securityRole" in currentUser()');
    expect(rules).toContain("function optionalUnchanged(field)");
    expect(rules).toContain("function validSelfSecurityRoleUpdate()");
    expect(rules).toContain('optionalUnchanged("stats")');
    expect(rules).toContain('optionalUnchanged("activeTeamId")');
    expect(rules).toContain('optionalUnchanged("linkedLegacyPlayerId")');
  });
});

describe("match result workflow Firestore rules", () => {
  it("authorizes proposal and history reads from the parent match teams", () => {
    const proposalBlock = rules.slice(
      rules.indexOf("match /resultProposals/{proposalId}"),
      rules.indexOf("match /resultHistory/{historyId}")
    );

    expect(rules).toContain("function matchParticipant(competitionId, matchId)");
    expect(rules).toContain(
      "allow read: if matchParticipant(competitionId, matchId) || canScoreMatches();"
    );
    expect(
      rules.match(
        /allow read: if matchParticipant\(competitionId, matchId\) \|\| canScoreMatches\(\);/g
      )
    ).toHaveLength(2);
    expect(proposalBlock).not.toContain("resource.data.homeTeamId");
    expect(proposalBlock).not.toContain("resource.data.awayTeamId");
  });

  it("fails closed when the parent match or either referenced team is missing", () => {
    const participantBlock = rules.slice(
      rules.indexOf("function matchParticipant(competitionId, matchId)"),
      rules.indexOf("function isOwnTeamJoinRequestId(requestId)")
    );

    expect(rules).toContain(
      "let parentMatch = get(/databases/$(database)/documents/competitions/$(competitionId)/matches/$(matchId));"
    );
    expect(participantBlock).toContain(
      "exists(/databases/$(database)/documents/competitions/$(competitionId)/matches/$(matchId))"
    );
    expect(participantBlock).toContain("parentMatch.data.homeTeamId is string");
    expect(participantBlock).toContain("parentMatch.data.awayTeamId is string");
    expect(participantBlock).toContain(
      "exists(/databases/$(database)/documents/teams/$(parentMatch.data.homeTeamId))"
    );
    expect(participantBlock).toContain(
      "exists(/databases/$(database)/documents/teams/$(parentMatch.data.awayTeamId))"
    );
    expect(participantBlock).toContain(
      "exists(/databases/$(database)/documents/teams/$(parentMatch.data.awayTeamId)) &&\n        (\n          teamMember(parentMatch.data.homeTeamId) ||"
    );
  });

  it("denies all client writes to proposals and result history", () => {
    const matchesBlock = rules.slice(
      rules.indexOf("match /matches/{matchId}"),
      rules.indexOf("match /fantasyTeams/{userId}")
    );

    expect(matchesBlock).toContain("match /resultProposals/{proposalId}");
    expect(matchesBlock).toContain("match /resultHistory/{historyId}");
    expect(matchesBlock.match(/allow write: if false;/g)).toHaveLength(2);
  });

  it("keeps direct match writes limited to scorers", () => {
    expect(rules).toContain("allow write: if canScoreMatches();");
  });
});

describe("notification Firestore rules", () => {
  it("allows notification reads only to the owning user or admins", () => {
    expect(rules).toContain("match /notifications/{notificationId}");
    expect(rules).toContain("allow read: if isSelf(userId) || isAdmin();");
  });

  it("denies all client notification writes", () => {
    const notificationsBlock = rules.slice(
      rules.indexOf("match /notifications/{notificationId}")
    );

    expect(notificationsBlock).toContain("allow write: if false;");
  });
});

describe("fantasy roster Firestore rules", () => {
  it("compares the fantasy deadline using a Firestore timestamp", () => {
    const fantasyOpenBlock = rules.slice(
      rules.indexOf("function competitionFantasyOpen(competitionId)"),
      rules.indexOf("function activeCompetitionId()")
    );

    expect(fantasyOpenBlock).toContain('"fantasyLockAtTimestamp" in competition.data');
    expect(fantasyOpenBlock).toContain("competition.data.fantasyLockAtTimestamp is timestamp");
    expect(fantasyOpenBlock).toContain("request.time < competition.data.fantasyLockAtTimestamp");
    expect(fantasyOpenBlock).not.toContain("request.time < competition.data.fantasyLockAt\n");
  });

  it("allows users to write only their own fantasy roster while the market is open", () => {
    const fantasyTeamsBlock = rules.slice(
      rules.indexOf("match /fantasyTeams/{userId}"),
      rules.indexOf("match /teamNames/{safeNameKey}")
    );

    expect(fantasyTeamsBlock).toContain("isSelf(userId)");
    expect(fantasyTeamsBlock).toContain("request.resource.data.ownerId == userId");
    expect(fantasyTeamsBlock).toContain("competitionFantasyOpen(competitionId)");
  });
});
