import { initializeApp } from "firebase-admin/app";

initializeApp();

export {
  completeUserOnboarding,
  updateParticipationType,
  updateUserSettings
} from "./profileFunctions.js";
export {
  cancelTeamJoinRequest,
  createTeam,
  deleteOrArchiveTeam,
  leaveTeam,
  requestTeamJoin,
  resolveTeamJoinRequest
} from "./teamFunctions.js";
export {
  correctLegacyPlayerLink,
  requestLegacyPlayerLink,
  reviewLegacyPlayerLink
} from "./legacyLinkFunctions.js";
export { saveMatchStats } from "./matchStatsFunctions.js";
export {
  approveMatchResult,
  proposeMatchResult,
  rejectMatchResult,
  saveOfficialMatchResult,
  startTournament
} from "./matchResultFunctions.js";
export { backfillLegacyTeams, backfillUserProfiles } from "./migrationFunctions.js";
