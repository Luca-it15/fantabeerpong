import { ResultContext, ResultNotices, useResultProgress } from "./features/matches/ResultProgress";
import { TableContext, TableBadge, TableAlerts } from "./features/matches/LiveTables";
﻿import { RegistrationClock } from "./features/teams/RegistrationClock";
import { historySources } from "./domain/teams/teamHistory";
import { HistoryAdmin } from "./features/teams/TeamHistory";
import { findEditionTeam, loginDestination } from "./domain/teams/teamEntry";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { FantasyTabContent } from "./components/app/FantasyTabContent";
import { FantasyRankingPage } from "./components/app/FantasyRankingPage";
import { FantasyScoringPage } from "./components/app/FantasyScoringPage";
import { TournamentTabContent } from "./components/app/TournamentTabContent";
import { TournamentRules } from "./features/help/TournamentRules";
import { AppHeader } from "./components/app/AppHeader";
import { AppSidebar, type AppTab, type TournamentTab } from "./components/app/AppSidebar";
import { PublicLanding } from "./components/public/PublicLanding";
import { AuthPanel as AccountAccessPanel } from "./features/auth/AuthPanel";
import { OnboardingPage } from "./features/auth/OnboardingPage";
import { HelpPage } from "./features/help/HelpPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { SettingsPage } from "./features/profile/SettingsPage";
import type { AdminTab } from "./features/admin/AdminHome";
import { RegistrationList } from "./features/teams/RegistrationList";
import { SharedDirectory } from "./features/teams/RegistrationShare";
import { TeamPage } from "./features/teams/TeamPage";
import { HallOfFamePage } from "./features/hallOfFame/HallOfFamePage";
import { LegacyLinkRequestsAdminPage } from "./features/admin/LegacyLinkRequestsAdminPage";
import { MyMatchesPage } from "./features/matches/MyMatchesPage";
import { useAuth } from "./lib/auth";
import type { AppUser, FantasyRoster, HallOfFameSnapshot, MainSettings, Match, Player, Team, TournamentSettings, UserRole } from "./types/domain";
import {
  advanceCompetitionPhase,
  deleteFantasyRoster,
  deletePlayer,
  generateFinalStage,
  generateTournamentSchedule,
  resetCompetitionProgress,
  rolloverCompletedEdition,
  startShotoutTimer,
  saveCompetition,
  saveFantasyRoster,
  saveGroupDrawAssignments,
  drawLeagueTeam,
  updateShootout,
  saveQualificationScore,
  savePlayer,
  setActiveCompetition,
  subscribeCompetition,
  subscribeCompetitions,
  subscribeFantasyTeams,
  subscribeHallOfFame,
  subscribeMainSettings,
  subscribeMatches,
  subscribePlayers,
  subscribeTeams,
  subscribeUsers,
  updateUserRole
} from "./services/tournamentService";
import { buildFantasyRanking, FANTASY_SCORING_RULES, getTeamWins } from "./utils/scoring";
import { computeGroupStandings,
  getDefaultSettings,
  getGroupDrawStatus,
  getKnockoutRoundLabel,
  getKnockoutRoundOrders,
  getScheduleSummary,
  hasCompletedGroupStage,
  hasCompletedShotoutPhase,
  isManualGroupDrawComplete,
  sanitizeGroupDrawAssignments,
  validateCompetitionConfiguration,
  validateTournamentSettings
} from "./utils/tournament";
import { resolveSeriesWinner } from "./domain/tournament/series";
import { getChampionsEliminationError } from "./domain/tournament/championsLeague";
import { getEditionNumbers } from "./domain/hallOfFame/hallOfFame";
import { getEligibleCompetitionTeams, isRegistration } from "./domain/teams/teamRules";
import {
  confirmedFantasyTeams,
  buildFantasyDraft,
  draftFromRoster,
  fantasyDraftsEqual,
  reconcileFantasyCaptain,
  serializeFantasyDraft,
  shouldConfirmFantasyExit,
  syncFantasyDraftState,
  type FantasyWizardStep
} from "./domain/fantasy/fantasyWizard";
import { teamRosterText } from "./utils/teamDisplay";
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from "./utils/dateTime";
import { compressProfileImage } from "./utils/imageProcessing";
import type { TeamJoinRequest } from "./types/teams";
import { subscribeOwnedRequests, teamCommands } from "./services/teamService";
import {
  prepareResultSaving, saveOfficialMatchResult, startTournament
} from "./services/matchResultService";
import { buildMyMatchRows, canShowMyMatchesTab, personalQualification, userBelongsToTeam } from "./domain/matches/myMatches";
import {
  resolveTableAnnouncements,
  type TableAnnouncement
} from "./domain/tournament/tableAnnouncements";

const AdminTabContent = lazy(() => import("./components/app/AdminTabContent"));

type PlayerFormState = {
  firstName: string;
  lastName: string;
  nickname: string;
  profileImageUrl: string;
};

const emptyPlayerForm: PlayerFormState = {
  firstName: "",
  lastName: "",
  nickname: "",
  profileImageUrl: ""
};


function normalizeIdList(values: string[]) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function hasCompetitionStructureChanged(current: TournamentSettings | null, draft: TournamentSettings) {
  if (!current || current.id !== draft.id) {
    return false;
  }

  const currentTeamIds = normalizeIdList(current.teamIds);
  const draftTeamIds = normalizeIdList(draft.teamIds);

  return current.format !== draft.format
    || Boolean(current.doubleQualification) !== Boolean(draft.doubleQualification)
    || Boolean(current.doubleShootout) !== Boolean(draft.doubleShootout)
    || current.matchMode !== draft.matchMode
    || current.groupDrawMode !== draft.groupDrawMode
    || current.groupsCount !== draft.groupsCount
    || current.teamsAdvancing !== draft.teamsAdvancing
    || currentTeamIds.length !== draftTeamIds.length
    || currentTeamIds.some((teamId, index) => teamId !== draftTeamIds[index]);
}

function useDeadline(date: string | null | undefined, defaultValue: boolean) {
  const [, setNow] = useState(Date.now);
  const deadline = date ? Date.parse(date) : NaN;
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    let timer: number;
    function schedule() {
      const currentTime = Date.now();
      setNow(currentTime);
      const remaining = deadline - currentTime;
      // A browser timeout cannot exceed a signed 32-bit integer.
      if (remaining > 0) timer = window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [deadline]);
  return date ? deadline <= Date.now() : defaultValue;
}

export default function App() {
  const { user, profile, loading, logOut } = useAuth();
  const [sharedHallId] = useState(() => new URLSearchParams(window.location.search).get("hall"));
  const [inviteId] = useState(() => new URLSearchParams(window.location.search).get("invito"));
  const [ownedRequests, setOwnedRequests] = useState<TeamJoinRequest[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>("tournament");
  const [adminTab, setAdminTab] = useState<AdminTab>("home");
  const [adminStep, setAdminStep] = useState(0);
  const [tournamentTab, setTournamentTab] = useState<TournamentTab>("overview");
  const [viewedPhase, setViewedPhase] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const desktop = window.matchMedia("(min-width: 1025px)");
    const close = () => setMobileMenuOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) close();
    };
    desktop.addEventListener("change", close);
    document.addEventListener("keydown", onKey);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileMenuOpen]);
  const [mainSettings, setMainSettings] = useState<MainSettings | null>(null);
  const [competitions, setCompetitions] = useState<TournamentSettings[]>([]);
  const [competitionListReady, setCompetitionListReady] = useState(false);
  const [teamsReady, setTeamsReady] = useState(false);
  const [enteredUid, setEnteredUid] = useState<string | null>(null);
  const [competition, setCompetition] = useState<TournamentSettings | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [rosters, setRosters] = useState<FantasyRoster[]>([]);
  const [fantasyRostersLoading, setFantasyRostersLoading] = useState(true);
  const [hallOfFame, setHallOfFame] = useState<HallOfFameSnapshot[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [competitionForm, setCompetitionForm] = useState<TournamentSettings>(getDefaultSettings);
  const [creatingCompetition, setCreatingCompetition] = useState(false);
  const [playerForm, setPlayerForm] = useState<PlayerFormState>(emptyPlayerForm);
  const [resultDrafts, setResultDrafts] = useState<Record<string, { home?: string; away?: string; winnerTeamId?: string }>>({});
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [fantasyStep, setFantasyStep] = useState<FantasyWizardStep>("teams");
  const [captainTeamId, setCaptainTeamId] = useState<string | null>(null);
  const [selectedDrawTeamId, setSelectedDrawTeamId] = useState("");
  const [manualDrawGroupId, setManualDrawGroupId] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const progress = useResultProgress();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [tableAnnouncements, setTableAnnouncements] = useState<TableAnnouncement[]>([]);
  const previousActiveMatchesRef = useRef<Record<string, string> | null>(null);
  const syncedFantasyContextKeyRef = useRef<string | null>(null);
  const latestFantasyContextKeyRef = useRef<string | null>(null);
  const fantasyBaselineRef = useRef(draftFromRoster(null));
  const currentFantasyDraftRef = useRef(draftFromRoster(null));
  const latestActiveTabRef = useRef<AppTab>("tournament");
  const latestSavedFantasyDraftRef = useRef(draftFromRoster(null));
  const latestHasUnsavedFantasyChangesRef = useRef(false);
  const loggingOutRef = useRef(false);

  const [entryError, setEntryError] = useState(false);
  useEffect(() => {
    const failed = () => setEntryError(true);
    const stopSettings = subscribeMainSettings(setMainSettings, failed);
    const stopEditions = subscribeCompetitions((rows) => {
      setCompetitions(rows);
      setCompetitionListReady(true);
    }, failed);
    const stopTeams = subscribeTeams((rows) => {
      setTeams(rows);
      setTeamsReady(true);
    }, failed);
    return () => {
      stopSettings();
      stopEditions();
      stopTeams();
    };
  }, []);
  useEffect(() => {
    if (user) return subscribePlayers(setPlayers);
    setPlayers([]);
  }, [user]);
  const needsHistory = activeTab === "hall-of-fame" || (activeTab === "admin" && adminTab === "competitions");
  useEffect(() => {
    if (!needsHistory) return;
    setHistoryFailed(false);
    setHallOfFame((previous) => previous?.length ? previous : null);
    const fail = () => setHistoryFailed(true);
    const timer = window.setTimeout(fail, 10000);
    const unsubscribe = subscribeHallOfFame((rows) => {
      window.clearTimeout(timer);
      setHistoryFailed(false);
      setHallOfFame(rows);
    }, fail);
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [needsHistory, historyAttempt]);
  useEffect(() => {
    if (profile?.role !== "admin" || activeTab !== "admin" || adminTab !== "users") {
      setUsers([]);
      return;
    }
    return subscribeUsers(setUsers);
  }, [profile?.role, activeTab, adminTab]);

  const activeCompetitionId = mainSettings?.activeCompetitionId ?? competitions[0]?.id ?? null;

  const pastTeams = useMemo(() =>
    activeCompetitionId && (activeTab === "team" || activeTab === "admin-links" || activeTab === "registrations")
      ? historySources(competitions, teams, activeCompetitionId) : [],
    [activeCompetitionId, activeTab, competitions, teams]);
  const allTeamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const myTeam = useMemo(() => user && profile?.participationType === "player"
    ? findEditionTeam(teams, activeCompetitionId, user.uid, profile.linkedLegacyPlayerId)
    : undefined, [teams, activeCompetitionId, user, profile?.participationType, profile?.linkedLegacyPlayerId]);
  const ownerId = myTeam?.ownerId === user?.uid && profile?.participationType === "player" ? user?.uid : null;
  useEffect(() => {
    setOwnedRequests([]);
    if (ownerId) return subscribeOwnedRequests(ownerId, activeCompetitionId, setOwnedRequests);
  }, [ownerId, activeCompetitionId]);

  useEffect(() => subscribeCompetition(activeCompetitionId, setCompetition), [activeCompetitionId]);
  useEffect(() => subscribeMatches(activeCompetitionId, setMatches), [activeCompetitionId]);
  useEffect(() => {
    setFantasyRostersLoading(true);
    setRosters([]);

    return subscribeFantasyTeams(user ? activeCompetitionId : null, (nextRosters) => {
      setRosters(nextRosters);
      setFantasyRostersLoading(false);
    });
  }, [activeCompetitionId, user]);

  useEffect(() => {
    if (!creatingCompetition && adminStep === 0) {
      setCompetitionForm(competition ?? getDefaultSettings());
    }
  }, [competition, creatingCompetition, adminStep]);

  useEffect(() => {
    if (competition?.competitionStage === "groups") {
      setViewedPhase("groups");
    } else if (competition?.competitionStage === "shotout") {
      setViewedPhase("shotout");
    } else if (competition?.competitionStage === "knockout" || competition?.competitionStage === "completed") {
      setViewedPhase("bracket");
    } else {
      setViewedPhase(null);
    }
  }, [competition?.competitionStage, competition?.visibleKnockoutRound, matches.length]);

  const isAdmin = profile?.role === "admin";
  const canScoreMatches = isAdmin || profile?.role === "marker";
  const liveMatchIds = useMemo(
    () => new Set(Object.values(competition?.activeMatchIdsByTable ?? {})),
    [competition?.activeMatchIdsByTable]
  );
  const scoringCalendar = canScoreMatches && activeTab === "tournament"
    && tournamentTab === "calendar" && liveMatchIds.size > 0;
  useEffect(() => {
    if (scoringCalendar) prepareResultSaving();
  }, [scoringCalendar, activeCompetitionId]);

  const groupStandings = useMemo(
    () => computeGroupStandings(teams, matches, competition?.qualificationScores, competition?.championsEliminatedTeams, competition?.leagueDraws, competition?.doubleQualification ? competition.shootoutAttempts : undefined),
    [teams, matches, competition?.qualificationScores, competition?.championsEliminatedTeams, competition?.leagueDraws, competition?.doubleQualification, competition?.shootoutAttempts]
  );

  useEffect(() => {
    previousActiveMatchesRef.current = null;
    setTableAnnouncements([]);
  }, [competition?.id]);

  useEffect(() => {
    if (!competition) return;
    const active = competition.activeMatchIdsByTable ?? {};
    const previous = previousActiveMatchesRef.current;
    const result = resolveTableAnnouncements(active, previous ?? {}, matches);

    if (result.ready) {
      setTableAnnouncements(current => [
        ...current.filter(item => item.id === item.tableNumber + "-" + active[item.tableNumber]),
        ...(previous ? result.announcements : [])
      ]);
      previousActiveMatchesRef.current = active;
    }
  }, [competition?.id, competition?.activeMatchIdsByTable, matches]);
  const eligibleCurrentTeams = useMemo(
    () => activeCompetitionId ? getEligibleCompetitionTeams(teams, activeCompetitionId) : [],
    [activeCompetitionId, teams]
  );
  const effectiveCompetitionTeamIds = useMemo(
    () => competition?.competitionStage === "setup"
      ? eligibleCurrentTeams.map((team) => team.id)
      : competition?.teamIds ?? [],
    [competition?.competitionStage, competition?.teamIds, eligibleCurrentTeams]
  );
  const manualGroupAssignments = useMemo(
    () => competition ? sanitizeGroupDrawAssignments(effectiveCompetitionTeamIds, competition.groupsCount, competition.groupDrawAssignments) : {},
    [competition, effectiveCompetitionTeamIds]
  );
  const groupIdByTeam = useMemo(() => new Map(groupStandings.map((row) => [row.teamId, row.groupId])), [groupStandings]);
  const competitionTeams = useMemo(() => {
    const selectedIds = new Set(effectiveCompetitionTeamIds);

    return teams
      .filter((team) => selectedIds.has(team.id))
      .map((team) => ({
        ...team,
        groupId: groupIdByTeam.get(team.id) ?? manualGroupAssignments[team.id] ?? null
      }));
  }, [effectiveCompetitionTeamIds, groupIdByTeam, manualGroupAssignments, teams]);
  const competitionTeamsById = useMemo(() => new Map(competitionTeams.map((team) => [team.id, team])), [competitionTeams]);
  const myCompetitionTeam = useMemo(() => {
    if (!user || profile?.participationType !== "player") return null;
    return competitionTeams.find((team) => userBelongsToTeam(user.uid, profile.linkedLegacyPlayerId, team)) ?? null;
  }, [competitionTeams, profile?.linkedLegacyPlayerId, profile?.participationType, user]);
  const qualification = personalQualification(competition, myCompetitionTeam?.id);
  const showMyMatches = canShowMyMatchesTab(user, profile, myCompetitionTeam, matches, Boolean(qualification));
  const myMatchRows = useMemo(() => buildMyMatchRows(matches, myCompetitionTeam?.id, liveMatchIds),
    [matches, myCompetitionTeam?.id, liveMatchIds]);

  useEffect(() => {
    if (activeTab === "my-matches" && !showMyMatches) {
      navigateTo("tournament", "overview");
    }
  }, [activeTab, showMyMatches]);
  const savedFantasyRoster = useMemo(
    () => user ? rosters.find((roster) => roster.ownerId === user.uid) ?? null : null,
    [rosters, user?.uid]
  );
  const savedFantasyTeamIdsKey = [...(savedFantasyRoster?.teamIds ?? [])].sort().join("\u0000");
  const savedFantasyCaptainTeamId = savedFantasyRoster?.captainTeamId ?? null;
  const fantasyTeams = useMemo(() => {
    const pool = competition?.competitionStage === "setup"
      ? confirmedFantasyTeams(teams, competition.id)
      : competitionTeams;
    return [...pool].sort((a, b) => a.name.localeCompare(b.name, "it", { numeric: true }));
  }, [competition, competitionTeams, teams]);
  const fantasyTeamIds = useMemo(() => fantasyTeams.map(team => team.id), [fantasyTeams]);
  const savedFantasyDraft = useMemo(() => {
    const allowedTeamIds = new Set(fantasyTeamIds);
    const rosterDraft = draftFromRoster(savedFantasyRoster);
    const teamIds = rosterDraft.teamIds.filter((teamId) => allowedTeamIds.has(teamId));

    return buildFantasyDraft(teamIds, rosterDraft.captainTeamId);
  }, [
    fantasyTeamIds,
    savedFantasyCaptainTeamId,
    savedFantasyTeamIdsKey
  ]);
  const currentFantasyDraft = useMemo(
    () => buildFantasyDraft(selectedTeamIds, captainTeamId),
    [captainTeamId, selectedTeamIds]
  );
  currentFantasyDraftRef.current = currentFantasyDraft;
  const hasUnsavedFantasyChanges = !fantasyDraftsEqual(currentFantasyDraft, savedFantasyDraft);
  latestActiveTabRef.current = activeTab;
  latestSavedFantasyDraftRef.current = savedFantasyDraft;
  latestHasUnsavedFantasyChangesRef.current = hasUnsavedFantasyChanges;

  useEffect(() => {
    if (!hasUnsavedFantasyChanges) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedFantasyChanges]);

  const teamWins = useMemo(() => getTeamWins(matches), [matches]);
  const fantasyRanking = useMemo(
    () => buildFantasyRanking(rosters, fantasyTeams, matches, competition ?? getDefaultSettings()),
    [competition, fantasyTeams, matches, rosters]
  );
  const registrationDeadline = activeCompetitionId ? mainSettings?.registrationDeadlines?.[activeCompetitionId] : undefined;
  const registrationsClosed = useDeadline(registrationDeadline, false);
  const countdown = registrationDeadline && <RegistrationClock deadline={registrationDeadline} />;
  const lockClosed = useDeadline(competition?.fantasyLockAt, false);
  const competitionHasStarted = useDeadline(competition?.competitionStartAt, true);
  const canViewTournamentDetails = isAdmin || competitionHasStarted;
  const shotoutPhaseComplete = useMemo(
    () => Boolean(competition && hasCompletedShotoutPhase(competitionTeams, matches, competition)),
    [competitionTeams, matches, competition]
  );
  const canGenerateFinalStage = competition?.format === "groups"
    && !competition.finalStageGenerated
    && shotoutPhaseComplete
    && (competition.competitionStage === "shotout"
      || (competition.competitionStage === "groups" && hasCompletedGroupStage(matches, competition)));
  const overallRows = useMemo(
    () =>
      [...competitionTeams]
        .map((team) => ({
          ...team,
          wins: teamWins.get(team.id) ?? 0
        }))
        .sort((left, right) => {
          if (right.wins !== left.wins) {
            return right.wins - left.wins;
          }

          return left.name.localeCompare(right.name, "it");
        }),
    [competitionTeams, teamWins]
  );
  const manualGroupDrawStatus = useMemo(
    () => competition ? getGroupDrawStatus(effectiveCompetitionTeamIds, competition.groupsCount, manualGroupAssignments) : [],
    [competition, effectiveCompetitionTeamIds, manualGroupAssignments]
  );
  const manualGroupDrawReady = competition
    ? competition.format !== "groups" || competition.groupDrawMode !== "manual" || isManualGroupDrawComplete(effectiveCompetitionTeamIds, competition.groupsCount, manualGroupAssignments)
    : false;
  const pendingDrawTeams = useMemo(
    () => competition?.format === "groups" && competition.groupDrawMode === "manual"
      ? competitionTeams.filter((team) => !manualGroupAssignments[team.id])
      : [],
    [competition?.format, competition?.groupDrawMode, competitionTeams, manualGroupAssignments]
  );
  const currentDrawTeam = useMemo(
    () => pendingDrawTeams.find((team) => team.id === selectedDrawTeamId) ?? pendingDrawTeams[0] ?? null,
    [pendingDrawTeams, selectedDrawTeamId]
  );
  const availableManualDrawGroups = useMemo(
    () => manualGroupDrawStatus.filter((group) => group.remaining > 0).map((group) => group.groupId),
    [manualGroupDrawStatus]
  );
  const hasSavedFantasyRoster = savedFantasyRoster !== null;
  const fantasyContextKey = user && competition ? `${user.uid}|${competition.id}` : null;
  latestFantasyContextKeyRef.current = fantasyContextKey;
  const isFantasyMutating = busyAction === "save-fantasy" || busyAction === "delete-fantasy";
  const selectedFantasyTeams = selectedTeamIds
    .map((teamId) => competitionTeamsById.get(teamId) ?? allTeamsById.get(teamId))
    .filter((team): team is Team => Boolean(team));

  useEffect(() => {
    const contextChanged = syncedFantasyContextKeyRef.current !== fantasyContextKey;
    const syncResult = syncFantasyDraftState({
      currentDraft: currentFantasyDraftRef.current,
      previousSavedDraft: fantasyBaselineRef.current,
      nextSavedDraft: savedFantasyDraft,
      allowedTeamIds: fantasyTeamIds,
      contextChanged,
      lockClosed
    });

    syncedFantasyContextKeyRef.current = fantasyContextKey;
    fantasyBaselineRef.current = syncResult.nextBaseline;

    if (!fantasyDraftsEqual(syncResult.nextDraft, currentFantasyDraftRef.current)) {
      currentFantasyDraftRef.current = syncResult.nextDraft;
      setSelectedTeamIds(syncResult.nextDraft.teamIds);
      setCaptainTeamId(syncResult.nextDraft.captainTeamId);
    }
    if (syncResult.shouldResetStep) {
      setFantasyStep("teams");
    }
  }, [
    fantasyTeamIds,
    fantasyContextKey,
    lockClosed,
    savedFantasyDraft
  ]);

  useEffect(() => {
    if (!isAdmin && (activeTab === "admin" || activeTab === "admin-links")) {
      setActiveTab("tournament");
    }
  }, [activeTab, isAdmin]);

  // Resolve the initial page once per sign-in, never on a later roster update.
  const entryReady = mainSettings !== null && competitionListReady && teamsReady;
  useEffect(() => {
    if (!user) {
      setEnteredUid(null);
      return;
    }
    if (!profile?.onboardingCompleted || profile.uid !== user.uid || enteredUid === user.uid) return;
    if (profile.participationType === "player" && !entryReady) return;

    const destination = loginDestination({
      participation: profile.participationType ?? null,
      hasInvite: Boolean(inviteId),
      hasTeam: Boolean(myTeam),
      hasEdition: competitions.some((item) => item.id === activeCompetitionId && !item.archivedAt)
    });
    const requested = sessionStorage.getItem("post-participation-navigation");
    const page = !inviteId && sharedHallId ? "hall-of-fame"
      : !inviteId && requested === "team" && profile.participationType === "player" ? "team" : destination;
    if (navigateTo(page, "overview")) {
      sessionStorage.removeItem("post-participation-navigation");
      setEnteredUid(user.uid);
    }
  }, [user, profile, enteredUid, entryReady, inviteId, sharedHallId, myTeam, competitions, activeCompetitionId]);

  useEffect(() => {
    if (activeTab !== "tournament") {
      setTournamentTab("overview");
    }
  }, [activeTab]);

  useEffect(() => {
    setSelectedDrawTeamId((current) => (
      pendingDrawTeams.some((team) => team.id === current)
        ? current
        : pendingDrawTeams[0]?.id ?? ""
    ));
  }, [pendingDrawTeams]);

  useEffect(() => {
    setManualDrawGroupId((current) => {
      if (availableManualDrawGroups.length === 0) {
        return "";
      }

      return availableManualDrawGroups.includes(current) ? current : availableManualDrawGroups[0];
    });
  }, [availableManualDrawGroups, currentDrawTeam?.id]);

  async function runAction(actionKey: string, task: () => Promise<void>) {
    setBusyAction(actionKey);
    setFeedback(null);
    setError(null);

    try {
      await task();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita.");
    } finally {
      setBusyAction(null);
    }
  }

  function cancelCompetitionEdit() {
    setCreatingCompetition(false);
    setCompetitionForm(competition ?? getDefaultSettings());
    setAdminStep(0);
    setError(null);
  }

  function startNewCompetition() {
    setCreatingCompetition(true);
    setCompetitionForm({
      ...getDefaultSettings(),
      name: "Nuova competizione"
    });
  }

  function toggleFantasyPick(teamId: string) {
    if (!competition || isFantasyMutating) {
      return;
    }

    const nextTeamIds = selectedTeamIds.includes(teamId)
      ? selectedTeamIds.filter((id) => id !== teamId)
      : selectedTeamIds.length >= competition.maxFantasyTeams
        ? selectedTeamIds
        : [...selectedTeamIds, teamId];

    setSelectedTeamIds(nextTeamIds);
    setCaptainTeamId((currentCaptainTeamId) => (
      reconcileFantasyCaptain(nextTeamIds, currentCaptainTeamId)
    ));
  }

  function selectFantasyCaptain(teamId: string) {
    if (!isFantasyMutating && selectedTeamIds.includes(teamId)) {
      setCaptainTeamId(teamId);
    }
  }

  async function runFantasyAction(
    actionKey: "save-fantasy" | "delete-fantasy",
    contextKey: string,
    task: () => Promise<void>
  ) {
    setBusyAction(actionKey);
    setFeedback(null);
    setError(null);

    try {
      await task();
      return latestFantasyContextKeyRef.current === contextKey;
    } catch (actionError) {
      if (latestFantasyContextKeyRef.current === contextKey) {
        setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita.");
      }
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePlayerImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Seleziona un'immagine valida per il profilo giocatore.");
      return;
    }

    await runAction("player-image", async () => {
      const profileImageUrl = await compressProfileImage(file);
      setPlayerForm((current) => ({ ...current, profileImageUrl }));
      setFeedback("Immagine profilo pronta per il salvataggio del giocatore.");
    });
  }

  async function handleSavePlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!playerForm.firstName.trim() || !playerForm.lastName.trim()) {
      setError("Inserisci nome e cognome del giocatore.");
      return;
    }

    await runAction("save-player", async () => {
      await savePlayer(playerForm);
      setPlayerForm(emptyPlayerForm);
      setFeedback("Giocatore salvato nell'anagrafica.");
    });
  }

  async function handleSaveCompetition() {
    if (!creatingCompetition && competition?.format === "groups"
      && (competitionForm.championsEliminatedTeams ?? null) !== (competition.championsEliminatedTeams ?? null)
      && (competition.finalStageGenerated || hasCompletedGroupStage(matches, competition))) {
      setError("Il numero di squadre eliminate si può modificare fino alla conclusione del girone.");
      return;
    }

    const setupTeamIds = competitionForm.competitionStage === "setup" && competitionForm.id === activeCompetitionId
      ? eligibleCurrentTeams.map((team) => team.id)
      : competitionForm.teamIds;
    const groupDrawAssignments = competitionForm.format === "groups" && competitionForm.groupDrawMode === "manual"
      ? sanitizeGroupDrawAssignments(setupTeamIds, competitionForm.groupsCount, competitionForm.groupDrawAssignments)
      : {};
    const draft: TournamentSettings = {
      ...competitionForm,
      teamIds: setupTeamIds,
      groupDrawAssignments,
      maxFantasyTeams: 5,
      captainMultiplier: 2,
      winPoints: FANTASY_SCORING_RULES.winPoints,
      finalStageGenerated: creatingCompetition ? false : competitionForm.finalStageGenerated
    };
    if (competition?.id === draft.id && matches.length && Boolean(competition.doubleShootout) !== Boolean(draft.doubleShootout)) {
      setError("Per cambiare il formato con un calendario esistente, crea una nuova edizione.");
      return;
    }
    const structureChanged = hasCompetitionStructureChanged(competition, draft);
    const nextDraft: TournamentSettings = structureChanged
      ? {
          ...draft,
          competitionStage: "setup",
          finalStageGenerated: false,
          visibleKnockoutRound: null
        }
      : draft;
    const validationError = validateCompetitionConfiguration(nextDraft)
      ?? (nextDraft.format === "groups" && nextDraft.competitionStage !== "setup"
        ? getChampionsEliminationError(nextDraft.championsEliminatedTeams, setupTeamIds.length) : null);

    if (validationError) {
      setError(validationError);
      return;
    }

    await runAction("save-competition", async () => {
      const savedCompetitionId = await saveCompetition(nextDraft);
      setResultDrafts({});
      setFeedback(
        creatingCompetition
          ? "Competizione creata e attivata."
          : structureChanged
            ? "Competizione aggiornata. Ora puoi rigenerare il calendario da Calendario e andamento."
            : "Competizione aggiornata."
      );

      if (!mainSettings?.activeCompetitionId || mainSettings?.activeCompetitionId !== savedCompetitionId) {
        await setActiveCompetition(savedCompetitionId);
      }
      setCreatingCompetition(false);
      setAdminStep(0);
    });
  }

  async function handleActivateCompetition(competitionIdToActivate: string) {
    await runAction(`competition-${competitionIdToActivate}`, async () => {
      await setActiveCompetition(competitionIdToActivate);
      setCreatingCompetition(false);
      setFeedback("Competizione attiva aggiornata.");
    });
  }
  async function handleGenerateSchedule() {
    if (!competition) {
      setError("Crea o attiva una competizione prima di generare il calendario.");
      return;
    }

    const validationError = validateTournamentSettings(competition, competitionTeams.length);
    if (validationError) {
      setError(validationError);
      return;
    }

    if (competition.format === "groups" && competition.groupDrawMode === "manual" && !manualGroupDrawReady) {
      setAdminTab("draw");
      setError("Completa prima l'estrazione manuale dei gironi dalla pagina Estrazione Girone.");
      return;
    }

    const hasExistingSchedule = matches.length > 0 || competition.competitionStage !== "setup";

    if (hasExistingSchedule) {
      const confirmed = window.confirm("Rigenerando il calendario verranno sostituiti gironi, tabellone, assegnazioni tavolo ed eventuali risultati. Il torneo tornera allo stato non avviato. Vuoi continuare?");

      if (!confirmed) {
        return;
      }
    }

    await runAction("generate-schedule", async () => {
      const normalized = {
        ...competition,
        teamIds: effectiveCompetitionTeamIds,
        groupDrawAssignments: competition.format === "groups" && competition.groupDrawMode === "manual"
          ? sanitizeGroupDrawAssignments(effectiveCompetitionTeamIds, competition.groupsCount, competition.groupDrawAssignments)
          : {},
        maxFantasyTeams: 5,
        captainMultiplier: 2,
        winPoints: FANTASY_SCORING_RULES.winPoints,
        finalStageGenerated: competition.format === "knockout"
      };
      if (!competition.doubleShootout && !competition.doubleQualification) await saveCompetition(normalized);
      await generateTournamentSchedule(normalized);
      setResultDrafts({});
      setFeedback(hasExistingSchedule ? "Calendario rigenerato con successo per la competizione attiva." : "Calendario generato con successo per la competizione attiva.");
    });
  }

  async function handleGenerateFinalStage() {
    if (!competition) {
      return;
    }

    await runAction("generate-finals", async () => {
      await generateFinalStage(competition, competitionTeams, matches);
      setFeedback(competition.competitionStage === "shotout" ? "Shotout conclusi. La prima fase a eliminazione diretta e ora visibile." : "Gironi chiusi. La prima fase a eliminazione diretta e ora visibile.");
    });
  }

  async function handleAssignCurrentTeamToGroup() {
    if (!competition || !currentDrawTeam) {
      return;
    }

    if (!manualDrawGroupId) {
      setError("Seleziona il girone assegnato esternamente prima di salvare.");
      return;
    }

    if (!availableManualDrawGroups.includes(manualDrawGroupId)) {
      setError("Il girone selezionato non e disponibile o ha gia raggiunto la capienza massima.");
      return;
    }

    await runAction("assign-group", async () => {
      await saveGroupDrawAssignments(competition, {
        ...manualGroupAssignments,
        [currentDrawTeam.id]: manualDrawGroupId
      });
      setFeedback(`${currentDrawTeam.name} assegnata a ${manualDrawGroupId}.`);
    });
  }

  async function handleResetGroupDraw() {
    if (!competition) {
      return;
    }

    const confirmed = window.confirm("Vuoi azzerare l'estrazione dei gironi e ricominciare da capo?");

    if (!confirmed) {
      return;
    }

    await runAction("reset-group-draw", async () => {
      await saveGroupDrawAssignments(competition, {});
      setFeedback("Estrazione dei gironi azzerata.");
    });
  }

  async function handleAdvanceKnockoutPhase() {
    if (!competition) {
      return;
    }

    await runAction("advance-phase", async () => {
      await advanceCompetitionPhase(competition);
      setFeedback(nextKnockoutRound ? `${currentKnockoutLabel} chiuso. Ora è visibile ${nextKnockoutLabel}.` : "Competizione segnata come conclusa.");
    });
  }

  async function handleResetCompetition() {
    if (!competition) {
      return;
    }

    const confirmed = window.confirm(`Sei sicuro di voler resettare la competizione \"${competition.name}\"? Verranno azzerati tutti i risultati inseriti e il torneo tornera all'inizio.`);

    if (!confirmed) {
      return;
    }

    await runAction("reset-competition", async () => {
      await resetCompetitionProgress(competition.id);
      setResultDrafts({});
      setFeedback("Competizione resettata. Tutti i risultati sono stati azzerati.");
    });
  }

  async function handleSaveFantasyTeam() {
    if (!user) {
      setError("Devi autenticarti per creare la tua squadra fanta.");
      return;
    }

    if (!competition) {
      setError("Non c'e una competizione attiva su cui iscriversi.");
      return;
    }

    if (lockClosed) {
      setError("La finestra per comporre la squadra fanta e chiusa.");
      return;
    }

    if (currentFantasyDraft.teamIds.length !== competition.maxFantasyTeams) {
      setError(`Devi selezionare esattamente ${competition.maxFantasyTeams} squadre.`);
      return;
    }

    if (!currentFantasyDraft.captainTeamId) {
      setError("Devi selezionare un capitano valido.");
      return;
    }

    const allowedTeamIds = new Set(fantasyTeamIds);
    if (currentFantasyDraft.teamIds.some((teamId) => !allowedTeamIds.has(teamId))) {
      setError("La squadra Fanta contiene una squadra non valida per la competizione corrente.");
      return;
    }

    const serializedDraft = serializeFantasyDraft(currentFantasyDraft);
    const actionContextKey = `${user.uid}|${competition.id}`;

    const roster = {
      ownerId: user.uid,
      displayName: profile?.displayName || user.displayName || user.email || "Giocatore",
      teamIds: serializedDraft.teamIds,
      captainTeamId: serializedDraft.captainTeamId
    };
    return runFantasyAction("save-fantasy", actionContextKey, async () => {
      await saveFantasyRoster(competition.id, roster);
      if (latestFantasyContextKeyRef.current === actionContextKey) {
        setRosters(previous => [...previous.filter(item => item.ownerId !== user.uid), roster]);
        setFantasyStep("teams");
      }
    });
  }

  async function handleStartTournament() {
    if (!competition) return;
    await runAction("start-tournament", async () => {
      await startTournament(competition.id);
      setFeedback("Torneo avviato. Le prime partite compatibili sono Live.");
    });
  }

  async function handleSaveQualificationScore(teamId: string, score: number) {
    if (!competition) return;
    await runAction(`qualification-${teamId}`, async () => {
      await saveQualificationScore(competition.id, teamId, score);
      setFeedback("Punteggio qualificazione salvato.");
    });
  }

  const rollover = competition?.competitionStage === "completed" && !competition.archivedAt
    && hallOfFame !== null && !historyFailed && !hallOfFame.some((snapshot) => snapshot.competitionId === competition.id)
    ? getEditionNumbers(competition)
    : null;

  async function handleRolloverEdition() {
    if (!competition || !rollover) return;
    const { current, next } = rollover;
    const confirmed = window.confirm(
      `Archiviare la ${current}ª edizione e attivare la ${next}ª?\n\n` +
      "I risultati e le squadre Fanta resteranno nello storico. I due podi saranno salvati nella Hall of Fame. " +
      "La nuova edizione avrà le stesse regole e partirà senza iscrizioni."
    );

    if (!confirmed) {
      return;
    }

    await runAction("rollover-edition", async () => {
      await rolloverCompletedEdition({
        competition,
        teams: competitionTeams,
        matches,
        fantasyRanking
      });
      navigateTo("hall-of-fame");
      setCreatingCompetition(false);
      setFeedback(`${current}ª edizione archiviata. La ${next}ª edizione è ora attiva.`);
    });
  }


  async function handleDeleteFantasyTeam() {
    if (!user) {
      setError("Devi autenticarti per cancellarti dal fanta.");
      return;
    }

    if (!competition) {
      setError("Non c'e una competizione attiva.");
      return;
    }

    if (lockClosed) {
      setError("Il mercato e chiuso: non puoi piu cancellare la tua squadra fanta.");
      return;
    }

    const confirmed = window.confirm("Vuoi davvero cancellarti dal Fanta Beer Pong? La tua squadra verra rimossa dalla classifica.");
    if (!confirmed) {
      return;
    }

    const actionContextKey = `${user.uid}|${competition.id}`;

    await runFantasyAction("delete-fantasy", actionContextKey, async () => {
      await deleteFantasyRoster(competition.id, user.uid);
      if (latestFantasyContextKeyRef.current === actionContextKey) {
        setSelectedTeamIds([]);
        setCaptainTeamId(null);
        setFantasyStep("teams");
        setFeedback("Ti sei cancellato dal Fanta Beer Pong.");
      }
    });
  }

  function saveResult(...args: Parameters<typeof progress.submit>) {
    setFeedback(null);
    setError(null);
    return progress.submit(...args);
  }

  async function handleResultSave(match: Match) {
    if (!competition) {
      return;
    }

    const draft = resultDrafts[match.id];
    const homeScore = Number(draft?.home);
    const winnerTeamId = draft?.winnerTeamId;

    if (match.stage === "shotout" && match.homeTeamId && !match.awayTeamId) {
      if (!draft?.home?.trim() || !Number.isInteger(homeScore) || homeScore < 0) {
        setError("Inserisci il punteggio dello shoutout.");
        return;
      }

      await saveResult(match.id, "save", async () => {
        await saveOfficialMatchResult({
          competitionId: competition.id,
          matchId: match.id,
          winnerTeamId: match.homeTeamId as string,
          homeScore,
          awayScore: 0
        });
        setResultDrafts((current) => {
          const next = { ...current };
          delete next[match.id];
          return next;
        });
        return `Punteggio shoutout salvato per ${match.homeTeamName}.`;
      });
      return;
    }

    if (!winnerTeamId) {
      setError("Seleziona la squadra vincente.");
      return;
    }

    await saveResult(match.id, "save", async () => {
      await saveOfficialMatchResult({
        competitionId: competition.id,
        matchId: match.id,
        winnerTeamId,
        homeScore: null,
        awayScore: null
      });
      setResultDrafts((current) => {
        const next = { ...current };
        delete next[match.id];
        return next;
      });
      return `Risultato salvato per ${match.homeTeamName} vs ${match.awayTeamName}.`;
    });
  }

  function handleResultDraftChange(matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) {
    setResultDrafts((current) => ({
      ...current,
      [matchId]: { ...current[matchId], [slot]: value }
    }));
  }

  async function handleStartShotoutTimer(match: Match) {
    if (!competition) {
      return;
    }

    await runAction(`timer-${match.id}`, async () => {
      await startShotoutTimer(competition.id, match.id);
      setFeedback(`Timer avviato per ${match.homeTeamName}.`);
    });
  }

  async function handleSetUserRole(targetUser: AppUser, nextRole: UserRole) {
    await runAction(`role-${targetUser.uid}`, async () => {
      await updateUserRole(targetUser.uid, nextRole);
      setFeedback(`${targetUser.email} ora ha ruolo ${nextRole}.`);
    });
  }

  async function deletePlayerAction(playerId: string) {
    await runAction(`delete-player-${playerId}`, async () => {
      await deletePlayer(playerId);
    });
  }

  const groupedStandings = useMemo(() => {
    const groups: Record<string, typeof groupStandings> = {};
    for (const row of groupStandings) (groups[row.groupId] ??= []).push(row);
    return groups;
  }, [groupStandings]);

  const { groupedGroupMatches, shotoutMatches, knockoutMatches, knockoutRoundOrders } = useMemo(() => {
    const groupedGroupMatches: Record<string, Match[]> = {};
    const shotoutMatches: Match[] = [];
    const knockoutMatches: Match[] = [];
    for (const match of matches) {
      if (match.stage === "group") (groupedGroupMatches[match.stageLabel] ??= []).push(match);
      if (match.stage === "shotout") shotoutMatches.push(match);
      if (match.stage === "knockout") knockoutMatches.push(match);
    }
    return { groupedGroupMatches, shotoutMatches, knockoutMatches, knockoutRoundOrders: getKnockoutRoundOrders(knockoutMatches) };
  }, [matches]);
  const currentKnockoutRound = competition?.competitionStage === "knockout" ? competition.visibleKnockoutRound ?? knockoutRoundOrders[0] ?? null : null;
  const viewedKnockoutRound = viewedPhase?.startsWith("ko-") ? Number(viewedPhase.replace("ko-", "")) : null;
  const visibleKnockoutMatches = viewedKnockoutRound ? knockoutMatches.filter((match) => match.roundOrder === viewedKnockoutRound) : [];
  const currentKnockoutLabel = getKnockoutRoundLabel(knockoutMatches, currentKnockoutRound);
  const nextKnockoutRound = currentKnockoutRound ? knockoutRoundOrders.find((roundOrder) => roundOrder > currentKnockoutRound) ?? null : null;
  const nextKnockoutLabel = getKnockoutRoundLabel(knockoutMatches, nextKnockoutRound);
  const showKnockoutTabs = Boolean(competition && (competition.format === "knockout" || competition.finalStageGenerated || competition.competitionStage === "knockout" || competition.competitionStage === "completed"));
  const hasGeneratedSchedule = Boolean(competition && (matches.length > 0 || competition.competitionStage !== "setup"));
  const manualGroupDrawIncomplete = Boolean(competition && competition.format === "groups" && competition.groupDrawMode === "manual" && !manualGroupDrawReady);
  const registrationOnly = competition?.competitionStage === "setup" && !competition.formatConfirmed && !hasGeneratedSchedule;
  const scheduleActionLabel = competition
    ? competition.format === "groups"
      ? hasGeneratedSchedule ? "Rigenera Calendario" : "Avvia Gironi"
      : hasGeneratedSchedule ? "Rigenera Tabellone" : "Avvia Tabellone"
    : "Genera Calendario";
  const publicWinnerName = useMemo(() => {
    if (competition?.competitionStage !== "completed") return null;
    const finalRound = knockoutRoundOrders[knockoutRoundOrders.length - 1];
    const winnerId = resolveSeriesWinner(knockoutMatches.filter((match) => match.roundOrder === finalRound));
    return winnerId ? competitionTeamsById.get(winnerId)?.name ?? "-" : null;
  }, [competition?.competitionStage, competitionTeamsById, knockoutMatches, knockoutRoundOrders]);
  const competitionSummaryLabel = competition && canViewTournamentDetails
    ? getScheduleSummary(competition, competitionTeams)
    : null;
  const competitionName = competition?.name || competitions[0]?.name || "Fanta Beer Pong";

  function discardFantasyDraft() {
    const draftToRestore = latestSavedFantasyDraftRef.current;
    currentFantasyDraftRef.current = draftToRestore;
    latestHasUnsavedFantasyChangesRef.current = false;
    setSelectedTeamIds(draftToRestore.teamIds);
    setCaptainTeamId(draftToRestore.captainTeamId);
    setFantasyStep("teams");
  }

  function confirmLeavingDirtyFantasyDraft(nextTab: string) {
    if (!shouldConfirmFantasyExit(
      latestActiveTabRef.current,
      latestHasUnsavedFantasyChangesRef.current,
      nextTab
    )) {
      return true;
    }

    return window.confirm("Hai modifiche non salvate. Vuoi uscire e perderle?");
  }

  function navigateTo(tab: AppTab, nextTournamentTab?: TournamentTab) {
    const shouldDiscardFantasyDraft = shouldConfirmFantasyExit(
      latestActiveTabRef.current,
      latestHasUnsavedFantasyChangesRef.current,
      tab
    );

    if (tab !== latestActiveTabRef.current) {
      if (!confirmLeavingDirtyFantasyDraft(tab)) {
        return false;
      }
      if (shouldDiscardFantasyDraft) {
        discardFantasyDraft();
      }
    }

    if (tab === "admin" && adminStep === 0) setAdminTab("home");
    latestActiveTabRef.current = tab;
    setActiveTab(tab);
    if (nextTournamentTab) {
      setTournamentTab(nextTournamentTab);
    }
    setMobileMenuOpen(false);
    return true;
  }

  async function handleLogout() {
    if (loggingOutRef.current || loggingOut || !confirmLeavingDirtyFantasyDraft("logout")) {
      return;
    }

    loggingOutRef.current = true;
    setLoggingOut(true);
    setError(null);

    try {
      await logOut();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Logout non riuscito.");
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  }

  async function handleExcludeTeam(team: Team) {
    if (!competition) {
      setError("Non c'è una competizione attiva.");
      return;
    }

    const confirmed = window.confirm(
      `La squadra "${team.name}" verrà esclusa e i giocatori saranno liberati. Vuoi continuare?`
    );

    if (!confirmed) {
      return;
    }

    await runAction(`exclude-team-${team.id}`, async () => {
      await teamCommands.exclude(competition.id, team.id);
      setFeedback("Squadra esclusa. I giocatori possono creare o raggiungere una nuova squadra.");
    });
  }

  if (user && profile?.onboardingCompleted && enteredUid !== user.uid && entryError && !entryReady) {
    return (
      <div className="public-shell">
        <div className="auth-wrapper" role="alert">
          <p>Impossibile caricare le squadre dell’edizione.</p>
          <button className="btn-primary" onClick={() => window.location.reload()}>Riprova</button>
        </div>
      </div>
    );
  }

  if (loading || (user && profile?.onboardingCompleted && enteredUid !== user.uid)) {
    return (
      <div className="public-shell">
        <div className="auth-wrapper fade-in" style={{ textAlign: 'center' }}>
          <h2>Caricamento...</h2>
          <p style={{ color: 'var(--text-muted)' }}>Sto verificando il tuo accesso Fanta.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <>
      {competition && <SharedDirectory closed={registrationsClosed} competitionId={competition.id} />}
      <PublicLanding competitionName={competitionName} winnerName={publicWinnerName} authPanel={<>{countdown}<AccountAccessPanel /></>} />
    </>;

  }

  if (!profile) {
    return (
      <div className="public-shell">
        <div className="auth-wrapper fade-in">
          <h2>Caricamento profilo...</h2>
        </div>
      </div>
    );
  }

  if (!profile.onboardingCompleted) {
    return <OnboardingPage />;
  }

  return (
    <div className={`modern-app ${mobileMenuOpen ? 'menu-open' : ''}`}>
      {competition && <SharedDirectory closed={registrationsClosed} competitionId={competition.id} />}
      {mobileMenuOpen && (
        <div className="mobile-overlay" onClick={() => setMobileMenuOpen(false)} />
      )}
      <AppSidebar
        activeTab={activeTab}
        displayName={profile.displayName}
        email={user.email ?? ""}
        imageUrl={profile.profileImageUrl ?? null}
        isAdmin={isAdmin}
        isOpen={mobileMenuOpen}
        showMyMatches={showMyMatches}
        teamRequestCount={ownedRequests.filter((request) => request.teamId === myTeam?.id).length}
        participationType={profile.participationType ?? null}
        roleLabel={isAdmin ? "Admin" : profile.role === "marker" ? "Segnapunti" : profile.participationType === "player" ? "Giocatore" : "Visitatore"}
        tournamentTab={tournamentTab}
        onClose={() => setMobileMenuOpen(false)}
        onLogout={() => void handleLogout()}
        onNavigate={navigateTo}
      />

      <ResultContext.Provider value={progress.results}>
      <TableContext.Provider value={competition}>
      <TableAlerts.Provider value={{ announcements: tableAnnouncements,
        dismiss: id => setTableAnnouncements(current => current.filter(item => item.id !== id)) }}>
      <main className="modern-content" data-calendar={activeTab === "tournament" && tournamentTab === "calendar"} inert={mobileMenuOpen}>
        <AppHeader
          competition={competition}
          competitionName={competitionName}
          competitionSummaryLabel={competitionSummaryLabel}
          lockClosed={lockClosed}
          menuOpen={mobileMenuOpen}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />

        <div className="page-container">
          {(["team", "tournament", "registrations"].includes(activeTab) ||
            (activeTab === "admin" && adminTab !== "teams")) && countdown}
          {!registrationsClosed && inviteId && profile.participationType !== "player" && activeTab === "settings" && (
            <p className="stage-note">Per accettare l’invito, passa a Giocatore.</p>
          )}
          {feedback && <div className="feedback-banner success">{feedback}</div>}
          {error && <div className="feedback-banner error">{error}</div>}

          {activeTab === "tournament" && tournamentTab === "calendar" && tableAnnouncements.length > 0 && (
            <details className="table-announcement-stack">
              <summary aria-live="polite">Nuove assegnazioni ai tavoli ({tableAnnouncements.length})</summary>
              {tableAnnouncements.map((announcement) => (
                <div className="table-announcement" key={announcement.id}>
                  <button
                    aria-label="Chiudi avviso"
                    onClick={() => setTableAnnouncements((current) => current.filter((item) => item.id !== announcement.id))}
                    type="button"
                  >
                    ×
                  </button>
                  <strong>Live <TableBadge number={announcement.tableNumber} /></strong>
                  <span>{announcement.homeTeamName}{announcement.awayTeamName && " contro " + announcement.awayTeamName}</span>
                </div>
              ))}
            </details>
          )}

          {activeTab === "tournament-rules" && <TournamentRules />}
          {activeTab === "tournament" && registrationOnly && (
            <section className="glass-card">
              <div className="glass-card-header">
                <h2>{registrationsClosed ? "Iscrizioni chiuse" : "Iscrizioni aperte"}</h2>
                <p>Il formato del torneo è ancora da definire.</p>
              </div>
              <button type="button" className="btn-primary" onClick={() => navigateTo("registrations")}>
                Squadre iscritte · {teams.filter(team => isRegistration(team, activeCompetitionId)).length}
              </button>
            </section>
          )}
          {activeTab === "tournament" && !registrationOnly && (
            <TournamentTabContent
              tournamentTab={tournamentTab}
              competition={competition}
              competitionTeams={competitionTeams}
              playersCount={players.length}
              matches={matches}
              rostersCount={rosters.length}
              publicWinnerName={publicWinnerName}
              currentKnockoutLabel={currentKnockoutLabel}
              manualGroupDrawReady={manualGroupDrawReady}
              viewedPhase={viewedPhase}
              setViewedPhase={setViewedPhase}
              shotoutMatches={shotoutMatches}
              showKnockoutTabs={showKnockoutTabs}
              knockoutRoundOrders={knockoutRoundOrders}
              knockoutMatches={knockoutMatches}
              groupedGroupMatches={groupedGroupMatches}
              groupedStandings={groupedStandings}
              myTeamId={myCompetitionTeam?.id}
              overallRows={overallRows}
              canScoreMatches={canScoreMatches}
              isAdmin={isAdmin}
              canViewTournamentDetails={canViewTournamentDetails}
              busyAction={busyAction}
              resultDrafts={resultDrafts}
              visibleKnockoutMatches={visibleKnockoutMatches}
              viewedKnockoutRound={viewedKnockoutRound}
              onResultDraftChange={handleResultDraftChange}
              onSaveResult={(match) => void handleResultSave(match)}
              onStartShotoutTimer={(match) => void handleStartShotoutTimer(match)}
              getKnockoutRoundLabel={getKnockoutRoundLabel}
              teamRosterText={teamRosterText}
              liveMatchIds={liveMatchIds}
              onSaveQualificationScore={handleSaveQualificationScore}
              onLeagueDraw={async teamId => {
                if (!competition) return;
                if (competition.competitionStage === "setup") {
                  setBusyAction("league-draw");
                  setError(null);
                  try {
                    return await drawLeagueTeam(competition.id, competitionTeams, teamId);
                  } finally {
                    setBusyAction(null);
                  }
                }
                await runAction("league-draw", async () => {
                  await drawLeagueTeam(competition.id, competitionTeams, teamId);
                });
              }}
              onShootout={action => runAction("shootout", async () => {
                if (competition) await updateShootout(competition.id, action);
              })}
            />
          )}
          {activeTab === "fantasy" && (
            <FantasyTabContent
              key={fantasyContextKey}
              competition={competition}
              competitionTeams={fantasyTeams}
              lockClosed={lockClosed}
              selectedTeamIds={selectedTeamIds}
              selectedFantasyTeams={selectedFantasyTeams}
              captainTeamId={captainTeamId}
              currentStep={fantasyStep}
              hasUnsavedChanges={hasUnsavedFantasyChanges}
              hasSavedRoster={hasSavedFantasyRoster}
              busyAction={busyAction}
              isMutating={isFantasyMutating}
              canDeleteFantasyTeam={hasSavedFantasyRoster}
              onStepChange={setFantasyStep}
              onToggleFantasyPick={toggleFantasyPick}
              onCaptainChange={selectFantasyCaptain}
              onSaveFantasyTeam={handleSaveFantasyTeam}
              onDeleteFantasyTeam={() => void handleDeleteFantasyTeam()}
              teamRosterText={teamRosterText}
            />
          )}
          {activeTab === "my-matches" && showMyMatches && (
            <MyMatchesPage rows={myMatchRows} qualification={qualification} />
          )}
          {activeTab === "fantasy-ranking" && (
            <FantasyRankingPage
              fantasyRanking={fantasyRanking}
              loading={fantasyRostersLoading}
              userId={user?.uid}
            />
          )}
          {activeTab === "fantasy-points" && <FantasyScoringPage />}
          {activeTab === "hall-of-fame" && (
            <HallOfFamePage
              snapshots={hallOfFame}
              sharedId={sharedHallId}
              origin={window.location.origin}
              failed={historyFailed}
              onRetry={() => setHistoryAttempt((attempt) => attempt + 1)}
            />
          )}
          {activeTab === "registrations" && (activeCompetitionId ? (
            <RegistrationList key={activeCompetitionId} competitionId={activeCompetitionId} teams={teams} sources={pastTeams} />
          ) : <p>Nessuna edizione attiva.</p>)}
          {activeTab === "team" && profile.participationType === "player" && (
            <TeamPage
              closed={registrationsClosed}
              key={user.uid + ":" + activeCompetitionId}
              competitionId={activeCompetitionId}
              team={myTeam}
              sources={pastTeams}
              teams={teams}
              inviteId={inviteId}
              ownedRequests={ownedRequests}
            />
          )}
          {activeTab === "profile" && <ProfilePage key={user.uid} teams={teams} editions={competitions}
            players={players} activeId={activeCompetitionId} matches={matches} ready={entryReady} />}
          {activeTab === "settings" && <SettingsPage onBecamePlayer={() => navigateTo("team")} />}
          {activeTab === "help" && <HelpPage />}
          {activeTab === "admin-links" && isAdmin && (
            <>
              {activeCompetitionId && <HistoryAdmin key={activeCompetitionId} id={activeCompetitionId} teams={teams} sources={pastTeams} />}
              <LegacyLinkRequestsAdminPage />
            </>
          )}

          {activeTab === "admin" && isAdmin && (
            <Suspense fallback={<p role="status">Caricamento pannello admin…</p>}>
              <AdminTabContent
                registrationDeadline={registrationDeadline}
                adminTab={adminTab}
                setAdminTab={setAdminTab}
                adminStep={adminStep}
                setAdminStep={setAdminStep}
                competition={competition}
                creatingCompetition={creatingCompetition}
                startNewCompetition={startNewCompetition}
                cancelCompetitionEdit={cancelCompetitionEdit}
                openLinks={() => navigateTo("admin-links")}
                competitionForm={competitionForm}
                setCompetitionForm={setCompetitionForm}
                handleSaveCompetition={handleSaveCompetition}
                competitions={competitions}
                activeCompetitionId={activeCompetitionId}
                handleActivateCompetition={handleActivateCompetition}
                rollover={rollover}
                handleRolloverEdition={handleRolloverEdition}
                busyAction={busyAction}
                formatDateTime={formatDateTime}
                toDateTimeLocalValue={toDateTimeLocalValue}
                fromDateTimeLocalValue={fromDateTimeLocalValue}
                manualGroupDrawIncomplete={manualGroupDrawIncomplete}
                hasGeneratedSchedule={hasGeneratedSchedule}
                handleGenerateSchedule={handleGenerateSchedule}
                handleStartTournament={handleStartTournament}
                matches={matches}
                scheduleActionLabel={scheduleActionLabel}
                manualGroupDrawReady={manualGroupDrawReady}
                pendingDrawTeams={pendingDrawTeams}
                shotoutMatches={shotoutMatches}
                canGenerateFinalStage={canGenerateFinalStage}
                handleGenerateFinalStage={handleGenerateFinalStage}
                knockoutRoundOrders={knockoutRoundOrders}
                knockoutMatches={knockoutMatches}
                handleAdvanceKnockoutPhase={handleAdvanceKnockoutPhase}
                canResetCompetition={hasGeneratedSchedule || Boolean((competition?.doubleShootout || competition?.doubleQualification) && Object.keys(competition.shootoutAttempts ?? {}).length)}
                handleResetCompetition={handleResetCompetition}
                shotoutPhaseComplete={shotoutPhaseComplete}
                currentDrawTeam={currentDrawTeam}
                selectedDrawTeamId={selectedDrawTeamId}
                setSelectedDrawTeamId={setSelectedDrawTeamId}
                manualDrawGroupId={manualDrawGroupId}
                setManualDrawGroupId={setManualDrawGroupId}
                availableManualDrawGroups={availableManualDrawGroups}
                handleAssignCurrentTeamToGroup={handleAssignCurrentTeamToGroup}
                manualGroupDrawStatus={manualGroupDrawStatus}
                competitionTeams={competitionTeams}
                competitionTeamsById={competitionTeamsById}
                handleResetGroupDraw={handleResetGroupDraw}
                playerForm={playerForm}
                setPlayerForm={setPlayerForm}
                handlePlayerImageChange={handlePlayerImageChange}
                handleSavePlayer={handleSavePlayer}
                players={players}
                deletePlayerAction={deletePlayerAction}
                teams={teams}
                handleExcludeTeam={handleExcludeTeam}
                users={users}
                currentUserId={user?.uid}
                handleSetUserRole={handleSetUserRole}
              />
            </Suspense>
          )}
        </div>
      </main>
      </TableAlerts.Provider>
      </TableContext.Provider>
      <ResultNotices {...progress} />
      </ResultContext.Provider>
    </div>
  );
}

























































