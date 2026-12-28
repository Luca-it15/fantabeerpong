import { DoubleShootout } from "../../features/matches/DoubleShootout";
import type { ShootoutAction } from "../../services/tournamentService";
import { LeagueStandings } from "../../features/matches/LeagueStandings";
import { LiveTables } from "../../features/matches/LiveTables";
import { useEffect, useState } from "react";
import { FixtureCard, FixtureSchedule } from "../../features/matches/FixtureSchedule";
import { MatchHeading } from "../../features/matches/MatchBoard";
import { bracketPositions, KnockoutBracket } from "../KnockoutBracket";
import { ShotoutBoard } from "../ShotoutBoard";
import { leagueEliminations, getChampionsQualifiedCount, getQualificationRanking, isQualificationScore } from "../../domain/tournament/championsLeague";
import type { GroupStanding, Match, Team, TournamentSettings } from "../../types/domain";

type ResultDraft = { home?: string; away?: string; winnerTeamId?: string };

type TournamentTabContentProps = {
  tournamentTab: "overview" | "calendar" | "rankings";
  competition: TournamentSettings | null;
  competitionTeams: Team[];
  playersCount: number;
  matches: Match[];
  rostersCount: number;
  publicWinnerName: string | null;
  currentKnockoutLabel: string;
  manualGroupDrawReady: boolean;
  viewedPhase: string | null;
  setViewedPhase: (phase: string) => void;
  shotoutMatches: Match[];
  showKnockoutTabs: boolean;
  knockoutRoundOrders: number[];
  knockoutMatches: Match[];
  groupedGroupMatches: Record<string, Match[]>;
  myTeamId?: string;
  groupedStandings: Record<string, GroupStanding[]>;
  overallRows: Array<Team & { wins: number }>;
  canScoreMatches: boolean;
  isAdmin: boolean;
  canViewTournamentDetails: boolean;
  busyAction: string | null;
  resultDrafts: Record<string, ResultDraft>;
  visibleKnockoutMatches: Match[];
  viewedKnockoutRound: number | null;
  onResultDraftChange: (matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) => void;
  onSaveResult: (match: Match) => void;
  onStartShotoutTimer: (match: Match) => void;
  getKnockoutRoundLabel: (matches: Match[], roundOrder: number | null) => string;
  teamRosterText: (team: Team) => string;
  liveMatchIds: ReadonlySet<string>;
  onLeagueDraw: (teamId: string) => Promise<number | undefined>;
  onShootout: (action: ShootoutAction) => void;
  onSaveQualificationScore: (teamId: string, score: number) => Promise<void>;
};

function QualificationBoard({
  competition,
  teams,
  isAdmin,
  busyAction,
  onSave
}: {
  competition: TournamentSettings;
  teams: Team[];
  isAdmin: boolean;
  busyAction: string | null;
  onSave: (teamId: string, score: number) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts(Object.fromEntries(teams.map((team) => [
      team.id,
      competition.qualificationScores[team.id] === undefined
        ? ""
        : String(competition.qualificationScores[team.id])
    ])));
  }, [competition.qualificationScores, teams]);

  const ranked = getQualificationRanking(teams, competition.qualificationScores);

  return (
    <section className="section-card qualification-board">
      <div className="section-head">
        <div>
          <p>Il punteggio determina le fasce del calendario e conta a parità di punti nel girone.</p>
        </div>
      </div>
      <div className="qualification-list">
        {ranked.map((team, index) => (
          <div className="qualification-row" key={team.id}>
            <strong>{index + 1}. {team.name}</strong>
            {isAdmin ? (
              <div>
                <input
                  aria-label={`Punteggio qualificazione ${team.name}`}
                  inputMode="numeric"
                  min="0"
                  step="1"
                  type="number"
                  value={drafts[team.id] ?? ""}
                  onChange={(event) => setDrafts((current) => ({ ...current, [team.id]: event.target.value }))}
                />
                <button
                  className="btn-primary"
                  disabled={busyAction === `qualification-${team.id}` || !drafts[team.id] || !isQualificationScore(Number(drafts[team.id]))}
                  onClick={() => void onSave(team.id, Number(drafts[team.id]))}
                  type="button"
                >
                  Salva
                </button>
              </div>
            ) : (
              <span>{competition.qualificationScores[team.id] ?? "–"}</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function TournamentTabContent({
  tournamentTab,
  competition,
  competitionTeams,
  playersCount,
  matches,
  rostersCount,
  publicWinnerName,
  currentKnockoutLabel,
  manualGroupDrawReady,
  viewedPhase,
  setViewedPhase,
  shotoutMatches,
  showKnockoutTabs,
  knockoutRoundOrders,
  knockoutMatches,
  groupedGroupMatches,
  myTeamId,
  groupedStandings,
  overallRows,
  canScoreMatches,
  isAdmin,
  canViewTournamentDetails,
  busyAction,
  resultDrafts,
  visibleKnockoutMatches,
  viewedKnockoutRound,
  onResultDraftChange,
  onSaveResult,
  onStartShotoutTimer,
  getKnockoutRoundLabel,
  teamRosterText,
  liveMatchIds,
  onLeagueDraw, onShootout, onSaveQualificationScore
}: TournamentTabContentProps) {
  const controls = {
    liveMatchIds, busyAction, resultDrafts, onDraftChange: onResultDraftChange, onSaveResult,
    canEditResults: canScoreMatches
  };
  const phases = [
    ...(competition?.format === "groups" ? [{ id: "groups", label: "Girone unico" }] : []),
    ...(shotoutMatches.length ? [{ id: "shotout", label: "Shoutout" }] : []),
    ...(showKnockoutTabs && knockoutMatches.length ? [{ id: "bracket", label: "Tabellone" }] : []),
    ...(showKnockoutTabs ? knockoutRoundOrders.map(order => ({
      id: `ko-${order}`, label: getKnockoutRoundLabel(knockoutMatches, order)
    })) : [])
  ];
  const phase = competition?.competitionStage === "groups" ? "Girone unico"
    : competition?.competitionStage === "shotout" ? "Shoutout"
    : competition?.competitionStage === "knockout" ? currentKnockoutLabel
    : competition?.competitionStage === "completed" ? "Torneo concluso" : "Qualificazioni";
  if (!canViewTournamentDetails) {
    const title = tournamentTab === "calendar" ? "Calendario Torneo" : tournamentTab === "rankings" ? "Classifiche" : "Overview Torneo";
    const subtitle = tournamentTab === "calendar"
      ? "Partite, gironi e tabellone per fase"
      : tournamentTab === "rankings"
        ? "Situazione attuale di gironi e torneo"
        : "Statistiche generali della competizione";

    return (
      <div className="glass-card">
        <div className="glass-card-header" style={{ marginBottom: 16 }}>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <div className="admin-locked">
          <p>I dettagli della competizione saranno visibili ai partecipanti all'inizio del torneo.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {tournamentTab === "overview" && (
        <div className="glass-card">
          <div className="glass-card-header">
            <h2>Overview Torneo</h2>
            <p>Statistiche generali della competizione</p>
          </div>
          {competition ? (
            <div className="stats-grid">
              <div className="stat-box"><span>Squadre in gara</span><strong>{competitionTeams.length}</strong></div>
              <div className="stat-box"><span>Giocatori registrati</span><strong>{playersCount}</strong></div>
              <div className="stat-box"><span>Match generati</span><strong>{matches.length}</strong></div>
              <div className="stat-box"><span>Partecipanti Fanta</span><strong>{rostersCount}</strong></div>
              <div className="stat-box" style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
                <span>Vincitore Torneo</span>
                <strong style={{ color: "var(--accent)", fontSize: "1.4rem", textAlign: "right" }}>{publicWinnerName ?? "Torneo in corso..."}</strong>
              </div>
            </div>
          ) : (
            <div className="admin-locked"><p>Nessuna competizione attiva. Un admin deve crearne una e attivarla.</p></div>
          )}
        </div>
      )}

      {tournamentTab === "calendar" && (
        <div className="glass-card fixture-page">
          <MatchHeading title="Calendario torneo" subtitle={competition
            ? `${phase} · ${matches.filter(match => match.status === "completed").length}/${matches.filter(match => match.status !== "bye").length} concluse`
            : "Nessuna edizione attiva"} />

          {!competition && <p className="fixture-empty">Il calendario sarà disponibile all’attivazione del torneo.</p>}
          {competition && (
            <>
              {competition.doubleShootout && !matches.length && <DoubleShootout key={competition.id} teams={competitionTeams}
                attempts={competition.shootoutAttempts ?? {}} settings={competition}
                save={isAdmin ? onShootout : undefined} busy={busyAction === "shootout"} />}
              <LiveTables competition={competition} matches={matches} />
              {competition.format === "groups" && (
                <details className="fixture-qualifications" open={!matches.length}>
                  <summary>Qualificazioni iniziali</summary>
                  {competition.doubleQualification ? <DoubleShootout qualification key={competition.id} teams={competitionTeams}
                    attempts={competition.shootoutAttempts ?? {}} settings={competition}
                    save={isAdmin && !matches.length ? onShootout : undefined}
                    onDraw={isAdmin && !matches.length ? onLeagueDraw : undefined}
                    busy={busyAction === "shootout" || busyAction === "league-draw"} /> :
                  <QualificationBoard competition={competition} teams={competitionTeams} isAdmin={isAdmin && !matches.length}
                    busyAction={busyAction} onSave={onSaveQualificationScore} />}
                </details>
              )}

              {matches.length === 0 ? competition.doubleShootout || competition.doubleQualification ? null : (
                competition.format === "groups" && competition.groupDrawMode === "manual" && !manualGroupDrawReady ? (
                  <div className="admin-locked"><p>Il calendario sarà disponibile dopo il sorteggio dei gironi.</p></div>
                ) : (
                  <div className="admin-locked"><p>Il calendario non è ancora disponibile.</p></div>
                )
              ) : (
                <>
                  {phases.length > 1 && (
                    <div className="fixture-phases" role="group" aria-label="Fase del torneo">
                      {phases.map(({id, label}) => (
                        <button key={id} type="button" aria-pressed={viewedPhase === id}
                          onClick={() => setViewedPhase(id)}>{label}</button>
                      ))}
                    </div>
                  )}

                  {viewedPhase === "groups" && (
                    <FixtureSchedule key={competition.id} groups={groupedGroupMatches}
                      standings={Object.values(groupedStandings).flat()} liveMatchIds={liveMatchIds}
                      renderMatch={match => <FixtureCard key={match.id} {...controls} match={match} />} />
                  )}

                  {viewedPhase === "shotout" && (
                    <ShotoutBoard {...controls} matches={shotoutMatches}
                      canStartTimer={isAdmin} onStartTimer={onStartShotoutTimer} />
                  )}

                  {(viewedPhase === "bracket" || viewedKnockoutRound !== null) && (
                    <KnockoutBracket {...controls} key={viewedPhase}
                      overview={viewedPhase === "bracket"}
                      positions={bracketPositions(groupedStandings, competition.doubleShootout
                        ? { teams: competitionTeams, attempts: competition.shootoutAttempts ?? {} } : undefined)}
                      matches={viewedPhase === "bracket" ? knockoutMatches : visibleKnockoutMatches}
                      canEditResults={canScoreMatches && (competition.competitionStage === "knockout" || competition.competitionStage === "completed")}
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {tournamentTab === "rankings" && (competition ? (
        competition.doubleShootout || (competition.doubleQualification && !matches.length) ? <div className="glass-card"><DoubleShootout qualification={competition.doubleQualification} teams={competitionTeams}
          attempts={competition.shootoutAttempts ?? {}} settings={!matches.length ? competition : undefined}
          onDraw={competition.doubleQualification && isAdmin && !matches.length ? onLeagueDraw : undefined}
          busy={busyAction === "league-draw"} /></div> :
        <LeagueStandings onDraw={isAdmin && competition.competitionStage === "groups" ? onLeagueDraw : undefined}
          drawBusy={busyAction === "league-draw"} attempts={competition.doubleQualification ? competition.shootoutAttempts : undefined} key={competition.id} groups={competition.format === "groups" ? groupedStandings : {}}
          qualifiedCount={getChampionsQualifiedCount(competitionTeams.length, leagueEliminations(competition, competitionTeams.length))}
          teams={overallRows} matches={matches} liveIds={liveMatchIds} mine={myTeamId} roster={teamRosterText} />
      ) : (
        <div className="glass-card admin-locked">Attiva una competizione per visualizzare le classifiche.</div>
      ))}
    </>
  );
}


