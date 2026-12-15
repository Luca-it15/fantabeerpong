import { useEffect, useMemo, useState } from "react";
import { useRef, type ChangeEvent, type FormEvent } from "react";
import { AdminTabContent } from "./components/app/AdminTabContent";
import { FantasyTabContent } from "./components/app/FantasyTabContent";
import { FantasyRankingPage } from "./components/app/FantasyRankingPage";
import { FantasyScoringPage } from "./components/app/FantasyScoringPage";
import { TournamentTabContent } from "./components/app/TournamentTabContent";
import { AppHeader } from "./components/app/AppHeader";
import { AppSidebar, type AppTab, type TournamentTab } from "./components/app/AppSidebar";
import { PublicLanding } from "./components/public/PublicLanding";
import { AuthPanel as AccountAccessPanel } from "./features/auth/AuthPanel";
import { OnboardingPage } from "./features/auth/OnboardingPage";
import { HelpPage } from "./features/help/HelpPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { SettingsPage } from "./features/profile/SettingsPage";
import { TeamPage } from "./features/teams/TeamPage";
import { HallOfFamePage } from "./features/hallOfFame/HallOfFamePage";
import { LegacyLinkRequestsAdminPage } from "./features/admin/LegacyLinkRequestsAdminPage";
import { MatchStatsEditor } from "./features/matches/MatchStatsEditor";
import { MyMatchesPage } from "./features/matches/MyMatchesPage";
import { saveMatchStats } from "./services/matchStatsService";
import type { PlayerMatchStats } from "./types/matchStats";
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
  isKnockoutRoundComplete,
  isManualGroupDrawComplete,
  sanitizeGroupDrawAssignments,
  validateCompetitionConfiguration,
  validateTournamentSettings
} from "./utils/tournament";
import { getEligibleTournamentTeams } from "./domain/teams/teamRules";
import {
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
  approveMatchResult,
  proposeMatchResult,
  rejectMatchResult,
  saveOfficialMatchResult,
  startTournament,
  subscribeMyMatchResultData,
  type MyMatchResultData
} from "./services/matchResultService";
import { buildMyMatchRows, canShowMyMatchesTab, countPendingApprovals } from "./domain/matches/myMatches";
import {
  resolveTableAnnouncements,
  type TableAnnouncement
} from "./domain/tournament/tableAnnouncements";
import type { MyMatchFilter } from "./types/matchResults";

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

type PendingResult = {
  match: Match;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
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
    || current.matchMode !== draft.matchMode
    || current.groupDrawMode !== draft.groupDrawMode
    || current.groupsCount !== draft.groupsCount
    || current.tableCount !== draft.tableCount
    || current.teamsAdvancing !== draft.teamsAdvancing
    || currentTeamIds.length !== draftTeamIds.length
    || currentTeamIds.some((teamId, index) => teamId !== draftTeamIds[index]);
}

function buildCompetitionProgress(competition: TournamentSettings | null, matches: Match[]) {
  const knockoutRoundOrders = getKnockoutRoundOrders(matches);
  const knockoutLabels = knockoutRoundOrders.map((roundOrder) => getKnockoutRoundLabel(matches, roundOrder));
  const hasShotoutStep = matches.some((match) => match.stage === "shotout") || competition?.competitionStage === "shotout";
  const steps = competition
    ? competition.format === "groups"
      ? ["Setup", "Gironi", ...(hasShotoutStep ? ["Shotout"] : []), ...knockoutLabels, "Conclusa"]
      : ["Setup", ...knockoutLabels, "Conclusa"]
    : ["Setup", "Conclusa"];

  if (!competition || matches.length === 0 || competition.competitionStage === "setup") {
    return { steps, currentStep: 0 };
  }

  if (competition.competitionStage === "groups") {
    return { steps, currentStep: Math.min(1, steps.length - 1) };
  }

  if (competition.competitionStage === "shotout") {
    return { steps, currentStep: Math.min(2, steps.length - 1) };
  }

  if (competition.competitionStage === "knockout") {
    const offset = competition.format === "groups" ? (hasShotoutStep ? 3 : 2) : 1;
    const currentRoundIndex = knockoutRoundOrders.indexOf(competition.visibleKnockoutRound ?? knockoutRoundOrders[0] ?? -1);
    return { steps, currentStep: currentRoundIndex >= 0 ? offset + currentRoundIndex : offset };
  }

  return { steps, currentStep: steps.length - 1 };
}

export default function App() {
  const { user, profile, loading, logOut } = useAuth();
  const [inviteId] = useState(() => new URLSearchParams(window.location.search).get("invito"));
  const [ownedRequests, setOwnedRequests] = useState<TeamJoinRequest[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>("tournament");
  const [adminTab, setAdminTab] = useState<"competitions" | "progress" | "draw" | "players" | "teams" | "users">("competitions");
  const [adminStep, setAdminStep] = useState(1);
  const [tournamentTab, setTournamentTab] = useState<TournamentTab>("overview");
  const [viewedPhase, setViewedPhase] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mainSettings, setMainSettings] = useState<MainSettings>({ activeCompetitionId: null });
  const [competitions, setCompetitions] = useState<TournamentSettings[]>([]);
  const [competition, setCompetition] = useState<TournamentSettings | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [myMatchData, setMyMatchData] = useState<MyMatchResultData>({ proposals: [], history: [], notifications: [] });
  const [myMatchesLoading, setMyMatchesLoading] = useState(true);
  const [myMatchesFilter, setMyMatchesFilter] = useState<MyMatchFilter>("play");
  const [rosters, setRosters] = useState<FantasyRoster[]>([]);
  const [fantasyRostersLoading, setFantasyRostersLoading] = useState(true);
  const [hallOfFame, setHallOfFame] = useState<HallOfFameSnapshot[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [competitionForm, setCompetitionForm] = useState<TournamentSettings>(getDefaultSettings());
  const [creatingCompetition, setCreatingCompetition] = useState(false);
  const [playerForm, setPlayerForm] = useState<PlayerFormState>(emptyPlayerForm);
  const [resultDrafts, setResultDrafts] = useState<Record<string, { home?: string; away?: string; winnerTeamId?: string }>>({});
  const [pendingResult, setPendingResult] = useState<PendingResult | null>(null);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [fantasyStep, setFantasyStep] = useState<FantasyWizardStep>("teams");
  const [captainTeamId, setCaptainTeamId] = useState<string | null>(null);
  const [selectedDrawTeamId, setSelectedDrawTeamId] = useState("");
  const [manualDrawGroupId, setManualDrawGroupId] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [tableAnnouncements, setTableAnnouncements] = useState<TableAnnouncement[]>([]);
  const previousActiveMatchesRef = useRef<Record<string, string>>({});
  const syncedFantasyContextKeyRef = useRef<string | null>(null);
  const latestFantasyContextKeyRef = useRef<string | null>(null);
  const fantasyBaselineRef = useRef(draftFromRoster(null));
  const currentFantasyDraftRef = useRef(draftFromRoster(null));
  const latestActiveTabRef = useRef<AppTab>("tournament");
  const latestSavedFantasyDraftRef = useRef(draftFromRoster(null));
  const latestHasUnsavedFantasyChangesRef = useRef(false);
  const loggingOutRef = useRef(false);

  useEffect(() => subscribeMainSettings(setMainSettings), []);
  useEffect(() => subscribeCompetitions(setCompetitions), []);
  useEffect(() => subscribePlayers(setPlayers), []);
  useEffect(() => subscribeTeams(setTeams), []);
  useEffect(() => subscribeHallOfFame(setHallOfFame), []);
  useEffect(() => {
    if (profile?.role !== "admin") {
      setUsers([]);
      return;
    }
    return subscribeUsers(setUsers);
  }, [profile?.role]);

  const activeCompetitionId = mainSettings.activeCompetitionId ?? competitions[0]?.id ?? null;

  const ownerId = profile?.activeTeamId && profile.participationType === "player" ? user?.uid : null;
  useEffect(() => {
    setOwnedRequests([]);
    if (ownerId) return subscribeOwnedRequests(ownerId, activeCompetitionId, setOwnedRequests);
  }, [ownerId, activeCompetitionId]);

  useEffect(() => subscribeCompetition(activeCompetitionId, setCompetition), [activeCompetitionId]);
  useEffect(() => subscribeMatches(activeCompetitionId, setMatches), [activeCompetitionId]);
  useEffect(() => {
    setFantasyRostersLoading(true);
    setRosters([]);

    return subscribeFantasyTeams(activeCompetitionId, (nextRosters) => {
      setRosters(nextRosters);
      setFantasyRostersLoading(false);
    });
  }, [activeCompetitionId]);

  useEffect(() => {
    if (!creatingCompetition) {
      setCompetitionForm(competition ?? getDefaultSettings());
    }
  }, [competition, creatingCompetition]);

  useEffect(() => {
    if (competition?.competitionStage === "groups") {
      setViewedPhase("groups");
    } else if (competition?.competitionStage === "shotout") {
      setViewedPhase("shotout");
    } else if (competition?.competitionStage === "knockout" || competition?.competitionStage === "completed") {
      setViewedPhase(`ko-${competition.visibleKnockoutRound ?? getKnockoutRoundOrders(matches)[0]}`);
    } else {
      setViewedPhase(null);
    }
  }, [competition?.competitionStage, competition?.visibleKnockoutRound, matches.length]);

  useEffect(() => {
    const timerId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, []);

  const isAdmin = profile?.role === "admin";
  const isMarker = profile?.role === "marker";
  const canScoreMatches = isAdmin || isMarker;
  const liveMatchIds = useMemo(
    () => new Set(Object.values(competition?.activeMatchIdsByTable ?? {})),
    [competition?.activeMatchIdsByTable]
  );
  const allTeamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const groupStandings = useMemo(
    () => computeGroupStandings(teams, matches, competition?.qualificationScores ?? {}),
    [teams, matches, competition?.qualificationScores]
  );

  useEffect(() => {
    const active = competition?.activeMatchIdsByTable ?? {};
    const previous = previousActiveMatchesRef.current;
    const result = resolveTableAnnouncements(active, previous, matches);

    if (result.announcements.length > 0) {
      setTableAnnouncements((current) => [
        ...current,
        ...result.announcements.filter((item) => !current.some((existing) => existing.id === item.id))
      ]);
    }
    if (result.ready) {
      previousActiveMatchesRef.current = active;
    }
  }, [competition?.activeMatchIdsByTable, matches]);
  const eligibleCurrentTeams = useMemo(
    () => activeCompetitionId ? getEligibleTournamentTeams(teams, activeCompetitionId) : [],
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
    const identities = new Set([user.uid, profile.linkedLegacyPlayerId].filter(Boolean));
    return competitionTeams.find((team) => (
      (team.memberIds ?? []).some((id) => identities.has(id))
      || team.playerIds.some((id) => identities.has(id))
      || (team.memberSnapshots ?? []).some((member) => (
        Boolean(member.userId && identities.has(member.userId))
        || Boolean(member.legacyPlayerId && identities.has(member.legacyPlayerId))
      ))
    )) ?? null;
  }, [competitionTeams, profile?.linkedLegacyPlayerId, profile?.participationType, user]);
  const showMyMatches = canShowMyMatchesTab(user, profile, myCompetitionTeam, matches);
  const myMatchRows = useMemo(() => buildMyMatchRows({
    matches,
    proposals: myMatchData.proposals,
    history: myMatchData.history,
    notifications: myMatchData.notifications,
    teamId: myCompetitionTeam?.id ?? "",
    currentUserId: user?.uid ?? "",
    liveMatchIds
  }), [liveMatchIds, matches, myCompetitionTeam?.id, myMatchData, user?.uid]);
  const myMatchesApprovalCount = countPendingApprovals(myMatchRows);

  useEffect(() => {
    setMyMatchesLoading(true);
    setMyMatchData({ proposals: [], history: [], notifications: [] });
    return subscribeMyMatchResultData({
      competitionId: activeCompetitionId,
      teamId: myCompetitionTeam?.id ?? null,
      userId: user?.uid ?? null,
      matches
    }, (data) => {
      setMyMatchData(data);
      setMyMatchesLoading(false);
    });
  }, [activeCompetitionId, matches, myCompetitionTeam?.id, user?.uid]);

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
  const effectiveCompetitionTeamIdsKey = [...effectiveCompetitionTeamIds].sort().join("\u0000");
  const savedFantasyDraft = useMemo(() => {
    const allowedTeamIds = new Set(effectiveCompetitionTeamIds);
    const rosterDraft = draftFromRoster(savedFantasyRoster);
    const teamIds = rosterDraft.teamIds.filter((teamId) => allowedTeamIds.has(teamId));

    return buildFantasyDraft(teamIds, rosterDraft.captainTeamId);
  }, [
    effectiveCompetitionTeamIdsKey,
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
    () => buildFantasyRanking(rosters, competitionTeams, matches, competition ?? getDefaultSettings()),
    [competition, competitionTeams, matches, rosters]
  );
  const lockClosed = competition?.fantasyLockAt ? new Date(competition.fantasyLockAt).getTime() <= Date.now() : false;
  const fantasyOwnerId = user?.uid ?? null;
  const competitionHasStarted = competition?.competitionStartAt ? new Date(competition.competitionStartAt).getTime() <= now : true;
  const canViewTournamentDetails = isAdmin || competitionHasStarted;
  const canGenerateFinalStage = competition
    ? competition.format === "groups"
      ? !competition.finalStageGenerated && ((competition.competitionStage === "groups" && hasCompletedGroupStage(matches, competition) && hasCompletedShotoutPhase(competitionTeams, matches, competition)) || (competition.competitionStage === "shotout" && hasCompletedShotoutPhase(competitionTeams, matches, competition)))
      : false
    : false;
  const shotoutPhaseComplete = competition ? hasCompletedShotoutPhase(competitionTeams, matches, competition) : false;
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
  const pendingDrawTeams = competition?.format === "groups" && competition.groupDrawMode === "manual"
    ? competitionTeams.filter((team) => !manualGroupAssignments[team.id])
    : [];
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
      allowedTeamIds: effectiveCompetitionTeamIds,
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
    effectiveCompetitionTeamIds,
    fantasyContextKey,
    lockClosed,
    savedFantasyDraft
  ]);

  useEffect(() => {
    if (!isAdmin && (activeTab === "admin" || activeTab === "admin-links")) {
      setActiveTab("tournament");
    }
  }, [activeTab, isAdmin]);

  useEffect(() => {
    if (!profile?.onboardingCompleted) {
      return;
    }

    if (inviteId) {
      navigateTo(profile.participationType === "player" ? "team" : "settings");
      sessionStorage.removeItem("post-participation-navigation");
      return;
    }
    const destination = sessionStorage.getItem("post-participation-navigation");
    if (destination === "team" || destination === "tournament") {
      if (navigateTo(destination)) {
        sessionStorage.removeItem("post-participation-navigation");
      }
    }
  }, [profile?.onboardingCompleted]);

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
    } catch (actionError) {
      if (latestFantasyContextKeyRef.current === contextKey) {
        setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita.");
      }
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
    const structureChanged = hasCompetitionStructureChanged(competition, draft);
    const nextDraft: TournamentSettings = structureChanged
      ? {
          ...draft,
          competitionStage: "setup",
          finalStageGenerated: false,
          visibleKnockoutRound: null
        }
      : draft;
    const validationError = validateCompetitionConfiguration(nextDraft);

    if (validationError) {
      setError(validationError);
      return;
    }

    await runAction("save-competition", async () => {
      const savedCompetitionId = await saveCompetition(nextDraft);
      setCreatingCompetition(false);
      setResultDrafts({});
      setFeedback(
        creatingCompetition
          ? "Competizione creata e attivata."
          : structureChanged
            ? "Competizione aggiornata. Ora puoi rigenerare il calendario dalla tab Andamento."
            : "Competizione aggiornata."
      );

      if (!mainSettings.activeCompetitionId || mainSettings.activeCompetitionId !== savedCompetitionId) {
        await setActiveCompetition(savedCompetitionId);
      }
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
      await saveCompetition(normalized);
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
      await advanceCompetitionPhase(competition, matches);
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

    const allowedTeamIds = new Set(effectiveCompetitionTeamIds);
    if (currentFantasyDraft.teamIds.some((teamId) => !allowedTeamIds.has(teamId))) {
      setError("La squadra Fanta contiene una squadra non valida per la competizione corrente.");
      return;
    }

    const serializedDraft = serializeFantasyDraft(currentFantasyDraft);
    const actionContextKey = `${user.uid}|${competition.id}`;

    await runFantasyAction("save-fantasy", actionContextKey, async () => {
      await saveFantasyRoster(competition.id, {
        ownerId: user.uid,
        displayName: profile?.displayName || user.displayName || user.email || "Giocatore",
        teamIds: serializedDraft.teamIds,
        captainTeamId: serializedDraft.captainTeamId
      });
      if (latestFantasyContextKeyRef.current === actionContextKey) {
        setFeedback("Squadra Fanta salvata.");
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

  async function handleRolloverEdition() {
    if (!competition) {
      setError("Non c'è una competizione attiva da archiviare.");
      return;
    }

    const confirmed = window.confirm(
      "Confermi il passaggio alla 11ª edizione?\n\n" +
      "La competizione attuale verrà archiviata come 10ª edizione mantenendo partite, risultati, classifiche e squadre Fanta. " +
      "Verrà creato uno snapshot immutabile nella Hall of Fame e una nuova 11ª edizione vuota diventerà attiva."
    );

    if (!confirmed) {
      return;
    }

    await runAction("rollover-edition", async () => {
      await rolloverCompletedEdition({
        competition,
        teams: competitionTeams,
        matches,
        fantasyRanking,
        currentEditionNumber: 10,
        nextEditionNumber: 11
      });
      navigateTo("hall-of-fame");
      setCreatingCompetition(false);
      setFeedback("10ª edizione archiviata. La 11ª edizione è ora attiva.");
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

  async function handleResultSave(match: Match) {
    if (!competition) {
      return;
    }

    const draft = resultDrafts[match.id];
    const homeScore = Number(draft?.home);
    const awayScore = Number(draft?.away);
    const winnerTeamId = draft?.winnerTeamId;

    if (match.stage === "shotout" && match.homeTeamId && !match.awayTeamId) {
      if (Number.isNaN(homeScore)) {
        setError("Inserisci il punteggio dello shoutout.");
        return;
      }

      await runAction(`result-${match.id}`, async () => {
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
        setFeedback(`Punteggio shoutout salvato per ${match.homeTeamName}.`);
      });
      return;
    }

    if (!winnerTeamId) {
      setError("Seleziona la squadra vincente.");
      return;
    }

    if (Number.isNaN(homeScore) || Number.isNaN(awayScore)) {
      setError("Inserisci i bicchieri rimasti per entrambe le squadre.");
      return;
    }

    const homeTeam = allTeamsById.get(match.homeTeamId ?? "");
    const awayTeam = allTeamsById.get(match.awayTeamId ?? "");
    if (!homeTeam || !awayTeam || homeTeam.playerIds.length !== 2 || awayTeam.playerIds.length !== 2) {
      setError("Per salvare le statistiche entrambe le squadre devono avere due giocatori registrati.");
      return;
    }

    setPendingResult({ match, homeScore, awayScore, winnerTeamId });
  }

  async function handleResultWithStats(
    homePlayers: PlayerMatchStats[],
    awayPlayers: PlayerMatchStats[]
  ) {
    if (!competition || !pendingResult) return;
    const { match, homeScore, awayScore, winnerTeamId } = pendingResult;

    await runAction(`result-${match.id}`, async () => {
      await saveOfficialMatchResult({
        competitionId: competition.id,
        matchId: match.id,
        winnerTeamId,
        homeScore,
        awayScore
      });
      await saveMatchStats({
        competitionId: competition.id,
        matchId: match.id,
        winnerTeamId,
        homePlayers,
        awayPlayers
      });
      setResultDrafts((current) => {
        const next = { ...current };
        delete next[match.id];
        return next;
      });
      setPendingResult(null);
      setFeedback(`Risultato salvato per ${match.homeTeamName} vs ${match.awayTeamName}.`);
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

  async function handleProposeMyMatch(matchId: string, homeScore: number, awayScore: number, winnerTeamId: string) {
    if (!competition) return;
    await runAction(`my-match-${matchId}`, async () => {
      await proposeMatchResult({ competitionId: competition.id, matchId, homeScore, awayScore, winnerTeamId });
      setFeedback("Proposta inviata. In attesa dell'approvazione avversaria.");
    });
  }

  async function handleApproveMyMatch(matchId: string, proposalId: string) {
    if (!competition) return;
    await runAction(`my-match-${matchId}`, async () => {
      await approveMatchResult({ competitionId: competition.id, matchId, proposalId });
      setFeedback("Risultato approvato e pubblicato.");
    });
  }

  async function handleRejectMyMatch(matchId: string, proposalId: string, rejectionReason: string) {
    if (!competition) return;
    await runAction(`my-match-${matchId}`, async () => {
      await rejectMatchResult({ competitionId: competition.id, matchId, proposalId, rejectionReason });
      setFeedback("Proposta rifiutata. È possibile inviare un nuovo risultato.");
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

  const groupedStandings = groupStandings.reduce<Record<string, typeof groupStandings>>((accumulator, row) => {
    const key = row.groupId;
    accumulator[key] = accumulator[key] ?? [];
    accumulator[key].push(row);
    return accumulator;
  }, {});

  const groupedGroupMatches = matches.filter((match) => match.stage === "group").reduce<Record<string, Match[]>>((accumulator, match) => {
    const key = match.stageLabel;
    accumulator[key] = accumulator[key] ?? [];
    accumulator[key].push(match);
    return accumulator;
  }, {});

  const shotoutMatches = matches.filter((match) => match.stage === "shotout");
  const knockoutMatches = matches.filter((match) => match.stage === "knockout");
  const knockoutRoundOrders = getKnockoutRoundOrders(knockoutMatches);
  const currentKnockoutRound = competition?.competitionStage === "knockout" ? competition.visibleKnockoutRound ?? knockoutRoundOrders[0] ?? null : null;
  const viewedKnockoutRound = viewedPhase?.startsWith("ko-") ? Number(viewedPhase.replace("ko-", "")) : null;
  const visibleKnockoutMatches = viewedKnockoutRound ? knockoutMatches.filter((match) => match.roundOrder === viewedKnockoutRound) : [];
  const currentKnockoutLabel = getKnockoutRoundLabel(knockoutMatches, currentKnockoutRound);
  const currentKnockoutRoundComplete = isKnockoutRoundComplete(knockoutMatches, currentKnockoutRound);
  const nextKnockoutRound = currentKnockoutRound ? knockoutRoundOrders.find((roundOrder) => roundOrder > currentKnockoutRound) ?? null : null;
  const nextKnockoutLabel = getKnockoutRoundLabel(knockoutMatches, nextKnockoutRound);
  const showKnockoutTabs = Boolean(competition && (competition.format === "knockout" || competition.finalStageGenerated || competition.competitionStage === "knockout" || competition.competitionStage === "completed"));
  const hasGeneratedSchedule = Boolean(competition && (matches.length > 0 || competition.competitionStage !== "setup"));
  const manualGroupDrawIncomplete = Boolean(competition && competition.format === "groups" && competition.groupDrawMode === "manual" && !manualGroupDrawReady);
  const scheduleActionLabel = competition
    ? competition.format === "groups"
      ? hasGeneratedSchedule ? "Rigenera Calendario" : "Avvia Gironi"
      : hasGeneratedSchedule ? "Rigenera Tabellone" : "Avvia Tabellone"
    : "Genera Calendario";
  const canResetCompetition = Boolean(competition && (matches.length > 0 || competition.competitionStage !== "setup"));
  const publicWinnerName = competition?.competitionStage === "completed"
    ? (() => {
        const finalMatches = matches.filter((match) => match.stage === "knockout" && match.status === "completed");
        if (finalMatches.length === 0) {
          return null;
        }

        const lastMatch = finalMatches.reduce((latest, match) => (latest.roundOrder > match.roundOrder ? latest : match));
        return competitionTeams.find((team) => team.id === lastMatch.winnerTeamId)?.name ?? "-";
      })()
    : null;
  const competitionProgress = buildCompetitionProgress(competition, matches);
  const competitionSummaryLabel = competition
    ? canViewTournamentDetails
      ? getScheduleSummary(competition, competitionTeams)
      : "Dettagli visibili all'inizio della competizione"
    : "Nessuna competizione attiva";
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

  if (loading) {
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
    return <PublicLanding competitionName={competitionName} winnerName={publicWinnerName} authPanel={<AccountAccessPanel />} />;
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
      {pendingResult ? (
        <MatchStatsEditor
          awayScore={pendingResult.awayScore}
          awayTeam={allTeamsById.get(pendingResult.match.awayTeamId ?? "")!}
          busy={busyAction === `result-${pendingResult.match.id}`}
          homeScore={pendingResult.homeScore}
          homeTeam={allTeamsById.get(pendingResult.match.homeTeamId ?? "")!}
          match={pendingResult.match}
          onCancel={() => setPendingResult(null)}
          onSubmit={handleResultWithStats}
        />
      ) : null}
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
        teamRequestCount={ownedRequests.filter((request) => request.teamId === profile.activeTeamId).length}
        myMatchesApprovalCount={myMatchesApprovalCount}
        participationType={profile.participationType ?? null}
        roleLabel={profile.role}
        tournamentTab={tournamentTab}
        onClose={() => setMobileMenuOpen(false)}
        onLogout={() => void handleLogout()}
        onNavigate={navigateTo}
      />

      <main className="modern-content">
        <AppHeader
          canViewTournamentDetails={canViewTournamentDetails}
          competition={competition}
          competitionName={competitionName}
          competitionSummaryLabel={competitionSummaryLabel}
          currentStep={competitionProgress.currentStep}
          lockClosed={lockClosed}
          steps={competitionProgress.steps}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />

        <div className="page-container">
          {inviteId && profile.participationType !== "player" && activeTab === "settings" && (
            <p className="stage-note">Per accettare l’invito, passa a Giocatore.</p>
          )}
          {feedback && <div className="feedback-banner success">{feedback}</div>}
          {error && <div className="feedback-banner error">{error}</div>}

          {activeTab === "tournament" && tournamentTab === "calendar" && tableAnnouncements.length > 0 && (
            <div className="table-announcement-stack" aria-live="polite">
              {tableAnnouncements.map((announcement) => (
                <div className="table-announcement" key={announcement.id}>
                  <button
                    aria-label="Chiudi avviso"
                    onClick={() => setTableAnnouncements((current) => current.filter((item) => item.id !== announcement.id))}
                    type="button"
                  >
                    ×
                  </button>
                  <strong>Prossima partita · Tavolo {announcement.tableNumber}</strong>
                  <span>{announcement.homeTeamName} contro {announcement.awayTeamName}</span>
                </div>
              ))}
            </div>
          )}

          {activeTab === "tournament" && (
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
              overallRows={overallRows}
              canScoreMatches={canScoreMatches}
              isAdmin={isAdmin}
              canViewTournamentDetails={canViewTournamentDetails}
              busyAction={busyAction}
              now={now}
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
            />
          )}
          {activeTab === "fantasy" && (
            <FantasyTabContent
              competition={competition}
              competitionTeams={competitionTeams}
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
              onSaveFantasyTeam={() => void handleSaveFantasyTeam()}
              onDeleteFantasyTeam={() => void handleDeleteFantasyTeam()}
              teamRosterText={teamRosterText}
            />
          )}
          {activeTab === "my-matches" && showMyMatches && (
            <MyMatchesPage
              rows={myMatchRows}
              activeFilter={myMatchesFilter}
              loading={myMatchesLoading}
              busyAction={busyAction}
              onFilterChange={setMyMatchesFilter}
              onPropose={(matchId, homeScore, awayScore, winnerTeamId) => void handleProposeMyMatch(matchId, homeScore, awayScore, winnerTeamId)}
              onApprove={(matchId, proposalId) => void handleApproveMyMatch(matchId, proposalId)}
              onReject={(matchId, proposalId, reason) => void handleRejectMyMatch(matchId, proposalId, reason)}
            />
          )}
          {activeTab === "fantasy-ranking" && (
            <FantasyRankingPage
              fantasyRanking={fantasyRanking}
              loading={fantasyRostersLoading}
              userId={user?.uid}
            />
          )}
          {activeTab === "fantasy-points" && <FantasyScoringPage />}
          {activeTab === "hall-of-fame" && <HallOfFamePage snapshots={hallOfFame} />}
          {activeTab === "team" && profile.participationType === "player" && <TeamPage key={activeCompetitionId} competitionId={activeCompetitionId} teams={teams} inviteId={inviteId} ownedRequests={ownedRequests} />}
          {activeTab === "profile" && <ProfilePage />}
          {activeTab === "settings" && <SettingsPage onBecamePlayer={() => navigateTo("team")} />}
          {activeTab === "help" && <HelpPage />}
          {activeTab === "admin-links" && isAdmin && <LegacyLinkRequestsAdminPage />}

          {activeTab === "admin" && isAdmin && (
            <AdminTabContent
              adminTab={adminTab}
              setAdminTab={setAdminTab}
              adminStep={adminStep}
              setAdminStep={setAdminStep}
              competition={competition}
              creatingCompetition={creatingCompetition}
              startNewCompetition={startNewCompetition}
              competitionForm={competitionForm}
              setCompetitionForm={setCompetitionForm}
              handleSaveCompetition={handleSaveCompetition}
              competitions={competitions}
              activeCompetitionId={activeCompetitionId}
              handleActivateCompetition={handleActivateCompetition}
              canRolloverEdition={Boolean(
                competition
                && competition.competitionStage === "completed"
                && !hallOfFame.some((snapshot) => snapshot.competitionId === competition.id)
              )}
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
              canResetCompetition={canResetCompetition}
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
          )}
        </div>
      </main>
    </div>
  );
}

























































