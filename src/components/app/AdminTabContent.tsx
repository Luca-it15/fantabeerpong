import { useState } from "react";
import { saveTableSettings } from "../../services/tournamentService";
import { TableConfiguration, LiveTables, TableBadge } from "../../features/matches/LiveTables";
import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from "react";
import type { AppUser, Match, Player, Team, TournamentSettings, UserRole } from "../../types/domain";
import { getGroupDrawStatus, getKnockoutRoundLabel, hasCompletedGroupStage, isKnockoutRoundComplete } from "../../utils/tournament";
import { teamRosterText } from "../../utils/teamDisplay";
import { LegacyPlayersAdminPage } from "../../features/admin/LegacyPlayersAdminPage";
import { DeadlineSettings } from "../../features/teams/RegistrationClock";
import { TeamsAdminPage } from "../../features/admin/TeamsAdminPage";
import { UsersAdminPage } from "../../features/admin/UsersAdminPage";
import { TournamentPreview, TournamentSimulationPage } from "../../features/admin/TournamentPreview";
import { ChampionsEliminationField } from "../../features/admin/ChampionsEliminationField";
import { CHAMPIONS_TEAM_COUNTS, getChampionsQualifiedCount, leagueEliminations } from "../../domain/tournament/championsLeague";

import { AdminHome, type AdminTab } from "../../features/admin/AdminHome";

function TableEditor({ competition }: { competition: TournamentSettings }) {
  const [draft, setDraft] = useState(competition);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setSaving(true);
    try {
      await saveTableSettings(draft);
      setEditing(false);
      setMessage("Tavoli aggiornati.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Impossibile aggiornare i tavoli.");
    } finally {
      setSaving(false);
    }
  }
  return <div className="table-editor">
    {editing ? <fieldset disabled={saving}>
      <TableConfiguration draft={draft} setDraft={setDraft} />
      <div className="table-editor-actions">
        <button type="button" className="btn-primary" onClick={() => void save()}>{saving ? "Salvataggio..." : "Salva tavoli"}</button>
        <button type="button" className="btn-ghost" onClick={() => { setEditing(false); setMessage(""); }}>Annulla</button>
      </div>
    </fieldset> : <button type="button" className="btn-ghost" onClick={() => {
      setDraft(competition);
      setMessage("");
      setEditing(true);
    }}>Configura tavoli ({competition.tableCount})</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}

const stepLabels = ["Nome e date", "Formato di gioco", "Squadre e tavoli", "Riepilogo"];

type PlayerFormState = {
  firstName: string;
  lastName: string;
  nickname: string;
  profileImageUrl: string;
};

type AdminTabContentProps = {
  adminTab: AdminTab;
  setAdminTab: (tab: AdminTab) => void;
  adminStep: number;
  setAdminStep: (step: number) => void;
  competition: TournamentSettings | null;
  creatingCompetition: boolean;
  startNewCompetition: () => void;
  cancelCompetitionEdit: () => void;
  openLinks: () => void;
  competitionForm: TournamentSettings;
  setCompetitionForm: Dispatch<SetStateAction<TournamentSettings>>;
  handleSaveCompetition: () => Promise<void>;
  competitions: TournamentSettings[];
  activeCompetitionId: string | null;
  registrationDeadline?: string;
  handleActivateCompetition: (competitionId: string) => Promise<void>;
  rollover: { current: number; next: number } | null;
  handleRolloverEdition: () => Promise<void>;
  busyAction: string | null;
  formatDateTime: (value: string | null) => string;
  toDateTimeLocalValue: (value: string | null) => string;
  fromDateTimeLocalValue: (value: string) => string | null;
  manualGroupDrawIncomplete: boolean;
  hasGeneratedSchedule: boolean;
  handleGenerateSchedule: () => Promise<void>;
  handleStartTournament: () => Promise<void>;
  matches: Match[];
  scheduleActionLabel: string;
  manualGroupDrawReady: boolean;
  pendingDrawTeams: Team[];
  shotoutMatches: Match[];
  canGenerateFinalStage: boolean;
  handleGenerateFinalStage: () => Promise<void>;
  knockoutRoundOrders: number[];
  knockoutMatches: Match[];
  handleAdvanceKnockoutPhase: () => Promise<void>;
  canResetCompetition: boolean;
  handleResetCompetition: () => Promise<void>;
  shotoutPhaseComplete: boolean;
  currentDrawTeam: Team | null;
  selectedDrawTeamId: string;
  setSelectedDrawTeamId: (teamId: string) => void;
  manualDrawGroupId: string;
  setManualDrawGroupId: (groupId: string) => void;
  availableManualDrawGroups: string[];
  handleAssignCurrentTeamToGroup: () => Promise<void>;
  manualGroupDrawStatus: ReturnType<typeof getGroupDrawStatus>;
  competitionTeams: Team[];
  competitionTeamsById: Map<string, Team>;
  handleResetGroupDraw: () => Promise<void>;
  playerForm: PlayerFormState;
  setPlayerForm: Dispatch<SetStateAction<PlayerFormState>>;
  handlePlayerImageChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleSavePlayer: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  players: Player[];
  deletePlayerAction: (playerId: string) => Promise<void>;
  teams: Team[];
  handleExcludeTeam: (team: Team) => Promise<void>;
  users: AppUser[];
  currentUserId?: string;
  handleSetUserRole: (targetUser: AppUser, nextRole: UserRole) => Promise<void>;
};

export default function AdminTabContent({
  adminTab,
  setAdminTab,
  adminStep,
  setAdminStep,
  competition,
  creatingCompetition,
  startNewCompetition,
  cancelCompetitionEdit,
  openLinks,
  competitionForm,
  setCompetitionForm,
  handleSaveCompetition,
  competitions,
  activeCompetitionId,
  registrationDeadline,
  handleActivateCompetition,
  rollover,
  handleRolloverEdition,
  busyAction,
  formatDateTime,
  toDateTimeLocalValue,
  fromDateTimeLocalValue,
  manualGroupDrawIncomplete,
  hasGeneratedSchedule,
  handleGenerateSchedule,
  handleStartTournament,
  matches,
  scheduleActionLabel,
  manualGroupDrawReady,
  pendingDrawTeams,
  shotoutMatches,
  canGenerateFinalStage,
  handleGenerateFinalStage,
  knockoutRoundOrders,
  knockoutMatches,
  handleAdvanceKnockoutPhase,
  canResetCompetition,
  handleResetCompetition,
  shotoutPhaseComplete,
  currentDrawTeam,
  selectedDrawTeamId,
  setSelectedDrawTeamId,
  manualDrawGroupId,
  setManualDrawGroupId,
  availableManualDrawGroups,
  handleAssignCurrentTeamToGroup,
  manualGroupDrawStatus,
  competitionTeams,
  competitionTeamsById,
  handleResetGroupDraw,
  playerForm,
  setPlayerForm,
  handlePlayerImageChange,
  handleSavePlayer,
  players,
  deletePlayerAction,
  teams,
  handleExcludeTeam,
  users,
  currentUserId,
  handleSetUserRole
}: AdminTabContentProps) {
  const setupCompetitionTeams = creatingCompetition ? [] : competitionTeams;
  const count = setupCompetitionTeams.length;
  const automatic = CHAMPIONS_TEAM_COUNTS.includes(count)
    ? count - getChampionsQualifiedCount(count, leagueEliminations({}, count)) : undefined;
  const eliminationLocked = !creatingCompetition && Boolean(competition?.format === "groups"
    && (competition.finalStageGenerated || hasCompletedGroupStage(matches, competition)));

  if (adminTab === "home") {
    return <AdminHome competitionId={activeCompetitionId} teams={teams} navigate={setAdminTab} openLinks={openLinks} />;
  }

  const otherEditions = competitions.filter(item => item.id !== activeCompetitionId);
  const editing = adminTab === "competitions" && adminStep > 0;
  const saving = busyAction === "save-competition";
  return (
    <div className={adminTab === "teams" ? "admin-workspace" : "glass-card admin-workspace"}>
      <button className="admin-back" type="button" disabled={saving}
        onClick={() => editing ? cancelCompetitionEdit() : setAdminTab("home")}>
        <span aria-hidden="true">←</span> {editing ? "Annulla e torna alle edizioni" : "Pannello admin"}
      </button>
      {adminTab === "competitions" && (
        <div className="admin-section fade-in">
          {!editing && (
            <>
              <h2>Gestisci edizioni</h2>
              <div className="edition-actions">
                {competition && (
                  <button className="btn-primary" type="button" onClick={() => {
                    setCompetitionForm(competition);
                    setAdminStep(1);
                  }}>
                    Modifica {competition.name}
                  </button>
                )}
                <button className={competition ? "btn-ghost" : "btn-primary"} type="button"
                  onClick={() => { startNewCompetition(); setAdminStep(1); }}>
                  Crea nuova edizione
                </button>
                    {rollover && (
                      <button className="btn-primary" disabled={busyAction === "rollover-edition"} onClick={() => void handleRolloverEdition()} type="button">
                        Archivia {rollover.current}ª e crea {rollover.next}ª edizione
                      </button>
                    )}
                  </div>

                  {rollover && (
                    <div className="stat-box" style={{ marginBottom: 24, borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
                      <h4 style={{ margin: '0 0 6px', color: 'var(--accent)' }}>Cambio edizione disponibile</h4>
                      <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                        La competizione è conclusa. Il passaggio conserva tutti i dati della {rollover.current}ª edizione, crea i due podi nella Hall of Fame e attiva la {rollover.next}ª edizione vuota con le stesse regole.
                      </p>
                    </div>
                  )}

              {otherEditions.length > 0 && (
                <details className="edition-list">
                  <summary>Altre edizioni ({otherEditions.length})</summary>
                  <div style={{ display: 'grid', gap: 12 }}>
                    {otherEditions.map((item) => {
                      return (
                        <div className="stat-box" key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0' }}>{item.name}</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{item.archivedAt ? "Archiviata" : item.competitionStartAt ? formatDateTime(item.competitionStartAt) : "Data da definire"}</p>
                          </div>
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                            {<button className="btn-ghost" onClick={() => void handleActivateCompetition(item.id)} type="button">Attiva</button>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}
            </>
          )}

          {editing && (
            <div className="edition-editor">
              <p>{creatingCompetition ? "Nuova edizione" : "Modifica edizione"}</p>
              <div className="edition-progress" aria-live="polite">
                <h2>{stepLabels[adminStep - 1]}</h2>
                <span>{adminStep} di {stepLabels.length}</span>
              </div>
              <progress aria-label="Avanzamento" max={stepLabels.length} value={adminStep} />
                      {adminStep === 1 && (
                        <div className="grid-form two-cols fade-in">
                          <div className="form-group"><label>Nome competizione</label><input value={competitionForm.name} onChange={(event) => setCompetitionForm((current) => ({ ...current, name: event.target.value }))} /></div>
                          <div className="form-group"><label>Chiusura mercato Fanta</label><input type="datetime-local" value={toDateTimeLocalValue(competitionForm.fantasyLockAt)} onChange={(event) => setCompetitionForm((current) => ({ ...current, fantasyLockAt: fromDateTimeLocalValue(event.target.value) }))} /></div>
                          <div className="form-group"><label>Inizio competizione</label><input type="datetime-local" value={toDateTimeLocalValue(competitionForm.competitionStartAt)} onChange={(event) => setCompetitionForm((current) => ({ ...current, competitionStartAt: fromDateTimeLocalValue(event.target.value) }))} /></div>
                          <div className="form-group"><label>Fine competizione</label><input type="datetime-local" value={toDateTimeLocalValue(competitionForm.competitionEndAt)} onChange={(event) => setCompetitionForm((current) => ({ ...current, competitionEndAt: fromDateTimeLocalValue(event.target.value) }))} /></div>
                          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}><button className="btn-primary" onClick={() => setAdminStep(2)} type="button">Avanti</button></div>
                        </div>
                      )}

                      {adminStep === 2 && (
                        <div className="grid-form two-cols fade-in">
                          <div className="form-group">
                            <label htmlFor="edition-tournament-format">Formato Torneo</label>
                            <select
                              id="edition-tournament-format"
                              value={competitionForm.formatConfirmed ? competitionForm.format : ""}
                              onChange={(event) => {
                                const format = event.target.value;
                                if (format !== "groups" && format !== "knockout") {
                                  setCompetitionForm((current) => ({ ...current, formatConfirmed: false }));
                                  return;
                                }
                                setCompetitionForm((current) => current.format === format && !current.doubleShootout
                                  ? { ...current, formatConfirmed: true }
                                  : { ...current, format, doubleShootout: false, doubleQualification: false, formatConfirmed: true, matchMode: "single",
                                      teamsAdvancing: format === "groups" ? 12 : current.teamsAdvancing,
                                      groupDrawMode: "automatic", groupDrawAssignments: {} });
                              }}
                            >
                              <option value="">Da definire</option>
                              <option value="groups">Formato Champions · Girone unico</option>
                              <option value="knockout">Eliminazione Diretta</option>
                            </select>
                          </div>
                          {competitionForm.formatConfirmed && competitionForm.format === "knockout" && !competitionForm.doubleShootout && <div className="form-group">
                            <label htmlFor="edition-match-mode">Modalità partita</label>
                            <select id="edition-match-mode" value={competitionForm.matchMode} onChange={(event) => setCompetitionForm((current) => ({ ...current, matchMode: event.target.value as TournamentSettings["matchMode"] }))}>
                              <option value="single">Partita Secca</option>
                              <option value="double">Andata e Ritorno</option>
                            </select>
                          </div>}
                          {competitionForm.formatConfirmed && competitionForm.format === "groups" && (
                            <>
                              <label className="qualification-option">
                                <input type="checkbox" checked={Boolean(competitionForm.doubleQualification)}
                                  disabled={!creatingCompetition && matches.length > 0}
                                  onChange={event => {
                                    const doubleQualification = event.target.checked;
                                    setCompetitionForm(current => ({ ...current, doubleQualification, groupDrawMode: "automatic", groupDrawAssignments: {} }));
                                  }} />
                                Doppia qualificazione
                              </label>
                              <div className="champions-edition-settings">
                                <strong>{count} squadre confermate</strong>
                                <ChampionsEliminationField automatic={automatic} teamCount={count}
                                  value={competitionForm.championsEliminatedTeams} disabled={eliminationLocked}
                                  onChange={championsEliminatedTeams => setCompetitionForm(current => ({ ...current, championsEliminatedTeams }))} />
                              </div>
                              {!competitionForm.doubleQualification && <div className="form-group">
                                <label>Modalità estrazione gironi</label>
                                <select
                                  value={competitionForm.groupDrawMode}
                                  onChange={(event) => setCompetitionForm((current) => ({
                                    ...current,
                                    groupDrawMode: event.target.value as TournamentSettings["groupDrawMode"],
                                    groupDrawAssignments: {}
                                  }))}
                                >
                                  <option value="automatic">Automatica</option>
                                  <option value="manual">Manuale</option>
                                </select>
                                <span style={{ color: "var(--text-muted)" }}>
                                  {competitionForm.groupDrawMode === "manual"
                                    ? "Le assegnazioni dovranno essere completate in Sorteggio dei gironi prima di generare il calendario."
                                    : "Gli abbinamenti verranno generati automaticamente in base ai punteggi di qualificazione."}
                                </span>
                              </div>}
                            </>
                          )}
                          <TournamentPreview settings={competitionForm}
                            roundsLocked={!creatingCompetition && matches.length > 0}
                            onRoundsChange={leagueRounds31 => setCompetitionForm(current => ({ ...current, leagueRounds31 }))} suggestedTeamCount={setupCompetitionTeams.length}
                          />
                          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(1)} type="button">Indietro</button>
                            <button className="btn-primary" onClick={() => setAdminStep(3)} type="button">Avanti</button>
                          </div>
                        </div>
                      )}

                      {adminStep === 3 && (
                        <div className="fade-in">
                          <label style={{ display: 'block', marginBottom: 12 }}>Squadre confermate ({setupCompetitionTeams.length})</label>
                          <p className="stage-note">Partecipano tutte le squadre confermate di questa edizione, anche con un solo giocatore registrato. Le squadre in attesa restano escluse.</p>
                          <div className="pick-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                            {setupCompetitionTeams.map((team) => (
                              <div className="pick-card selected" key={team.id} style={{ padding: 12 }}>
                                <div className="pick-info"><h4 style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>{team.name}</h4></div>
                              </div>
                            ))}
                          </div>
                          <TableConfiguration draft={competitionForm} setDraft={setCompetitionForm} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(2)} type="button">Indietro</button>
                            <button className="btn-primary" onClick={() => setAdminStep(4)} type="button">Avanti</button>
                          </div>
                        </div>
                      )}

                      {adminStep === 4 && (
                        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                          <dl className="edition-summary">
                            <dt>Nome</dt><dd>{competitionForm.name}</dd>
                            <dt>Chiusura Fanta</dt><dd>{formatDateTime(competitionForm.fantasyLockAt)}</dd>
                            <dt>Inizio</dt><dd>{formatDateTime(competitionForm.competitionStartAt)}</dd>
                            <dt>Fine</dt><dd>{formatDateTime(competitionForm.competitionEndAt)}</dd>
                            <dt>Formato</dt><dd>{!competitionForm.formatConfirmed ? "Da definire" :
                              competitionForm.doubleShootout ? "Doppio shootout" : competitionForm.doubleQualification ? "Doppia qualificazione + girone Champions" : competitionForm.format === "groups" ? "Girone unico" : "Eliminazione diretta"}</dd>
                            <dt>Squadre pronte</dt><dd>{setupCompetitionTeams.length}</dd>
                            {competitionForm.formatConfirmed && competitionForm.format === "groups" && (
                              <><dt>Eliminate dopo il girone</dt><dd>{competitionForm.championsEliminatedTeams ?? (automatic == null ? "Automatico" : `Automatico · ${automatic} eliminate, ${count - automatic} qualificate`)}</dd></>
                            )}
                            <dt>Tavoli</dt><dd>{competitionForm.tableCount}</dd>
                          </dl>
                          {creatingCompetition && <p>Al salvataggio questa diventerà l’edizione attiva.</p>}
                          {competitionForm.formatConfirmed && competitionForm.format === "groups" && (
                            <p><strong>Estrazione gironi:</strong> {competitionForm.groupDrawMode === "manual" ? "Manuale" : "Automatica"}</p>
                          )}
                          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(3)} type="button">Indietro</button>
                            <button className="btn-primary" disabled={busyAction === "save-competition"} onClick={() => void handleSaveCompetition()} type="button">
                              {creatingCompetition ? "Crea e attiva" : "Salva modifiche"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              )}

              {adminTab === "preview" && <TournamentSimulationPage />}

              {adminTab === "progress" && (
                <div className="admin-section fade-in">
                  <h3 style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 16 }}>Calendario e andamento</h3>

                  {!competition ? (
                    <div className="admin-locked"><p>Attiva prima un’edizione da Gestisci edizioni.</p></div>
                  ) : !hasGeneratedSchedule && !competition.formatConfirmed ? (
                    <div className="admin-locked">
                      <p>Per generare il calendario, scegli e salva il formato in Gestisci edizioni.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                        <div>
                          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Calendario</h4>
                          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                            {competition.doubleQualification && !hasGeneratedSchedule
                              ? "In Torneo → Calendario, salva entrambe le manche ed estrai un numero per ogni squadra. Poi avvia il girone qui."
                              : competition.doubleShootout && !hasGeneratedSchedule
                              ? "In Torneo → Calendario, salva le due manche per tutte le squadre. Poi genera i playoff qui."
                              : manualGroupDrawIncomplete
                              ? "Completa prima l'estrazione manuale dei gironi dalla pagina dedicata, poi genera il calendario."
                              : hasGeneratedSchedule
                                ? "Puoi rigenerare il calendario dopo aver modificato squadre o formato. L'azione sostituisce il tabellone corrente."
                                : "Genera il calendario iniziale della competizione attiva."}
                          </p>
                        </div>
                        <div>
                          <button className={hasGeneratedSchedule ? "btn-ghost" : "btn-primary"} disabled={busyAction === "generate-schedule" || manualGroupDrawIncomplete} onClick={() => void handleGenerateSchedule()} type="button">{scheduleActionLabel}</button>
                        </div>
                      </div>

                      {hasGeneratedSchedule && (
                        <div className="stat-box" style={{ padding: '16px 20px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                            <div>
                              <h4 style={{ margin: '0 0 4px' }}>Tavoli e avvio torneo</h4>
                              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                                {competition.tournamentStartedAt
                                  ? "Il torneo è avviato: ogni tavolo libero riceve automaticamente la prossima partita, dando precedenza alle squadre che hanno giocato meno."
                                  : "Avvia il torneo per assegnare automaticamente le prime partite ai tavoli disponibili."}
                              </p>
                            </div>
                            {competition.tournamentStartedAt
                              ? <span className="status-capsule highlight">Torneo avviato</span>
                              : <button className="btn-primary" disabled={busyAction === "start-tournament"} onClick={() => void handleStartTournament()} type="button">Avvia torneo</button>}
                          </div>

                          {competition.competitionStage !== "completed" &&
                            <TableEditor key={competition.id} competition={competition} />}
                          <LiveTables competition={competition} matches={matches} />
                          <details>
                            <summary style={{ cursor: "pointer" }}>Tutte le assegnazioni ({matches.length})</summary>
                          <div className="table-assignment-list">
                            {[...matches]
                              .sort((left, right) => left.roundOrder - right.roundOrder || left.pairOrder - right.pairOrder || left.leg - right.leg)
                              .map((match) => (
                                <div className="table-assignment-row" key={match.id}>
                                  <div>
                                    <strong>{match.homeTeamName || "Da definire"} vs {match.awayTeamName || "Da definire"}</strong>
                                    <p>{match.stageLabel}{match.leg > 1 ? ` · Leg ${match.leg}` : ""}</p>
                                  </div>
                                  <span className="status-capsule">
                                    {match.status === "bye" ? "Passaggio diretto" : match.status === "completed"
                                      ? <>Conclusa {match.tableNumber && <TableBadge compact number={match.tableNumber} />}</>
                                      : match.tableNumber && competition.activeMatchIdsByTable[match.tableNumber] === match.id
                                        ? <>Live <TableBadge number={match.tableNumber} /></> : "In attesa"}
                                  </span>
                                </div>
                              ))}
                          </div>
                          </details>
                        </div>
                      )}

                      {competition.format === "groups" && competition.groupDrawMode === "manual" && (
                        <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Sorteggio dei gironi</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                              Stato: {manualGroupDrawReady ? "Completata" : `Da completare (${pendingDrawTeams.length} squadre ancora da estrarre)`}
                            </p>
                          </div>
                          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <button className="btn-ghost" onClick={() => setAdminTab("draw")} type="button">Apri Pagina</button>
                          </div>
                        </div>
                      )}

                      {competition.format === "groups" && (
                        <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Fase a Gironi</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                              Stato: {competition.competitionStage === "setup" ? "Da iniziare" : competition.competitionStage === "groups" ? "In corso" : competition.competitionStage === "shotout" ? "In spareggio" : competition.competitionStage === "knockout" ? "Qualificazioni chiuse" : "Conclusa"}
                            </p>
                          </div>
                          <div>
                            {competition.leagueDraws && !shotoutPhaseComplete && <p>Completa le estrazioni in Torneo → Classifiche.</p>}
                            {competition.competitionStage === "groups" && (
                              <button className="btn-primary" disabled={!canGenerateFinalStage || busyAction === "generate-finals"} onClick={() => void handleGenerateFinalStage()} type="button">Chiudi Gironi e Avvia Finale</button>
                            )}
                          </div>
                        </div>
                      )}

                      {competition.format === "groups" && shotoutMatches.length > 0 && (
                        <div className="stat-box shotout-progress-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Fase Shotout</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                              Stato: {competition.competitionStage === "shotout" ? (shotoutPhaseComplete ? "Completata" : "In corso") : "Completata"}
                            </p>
                          </div>
                          <div>
                            {competition.competitionStage === "shotout" && (
                              <button className="btn-danger" disabled={!canGenerateFinalStage || busyAction === "generate-finals"} onClick={() => void handleGenerateFinalStage()} type="button">
                                Chiudi Shotout e Avvia Finale
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {knockoutRoundOrders.map((koOrder) => {
                        const isRoundInPast = competition.competitionStage === "completed" || (competition.visibleKnockoutRound !== null && koOrder < competition.visibleKnockoutRound);
                        const isRoundCurrent = competition.competitionStage === "knockout" && koOrder === competition.visibleKnockoutRound;
                        const isRoundCompleteAndReadyToAdvance = isRoundCurrent && isKnockoutRoundComplete(knockoutMatches, koOrder);
                        const isTournamentComplete = isRoundCurrent && koOrder === knockoutRoundOrders[knockoutRoundOrders.length - 1] && isRoundCompleteAndReadyToAdvance;

                        return (
                          <div className="stat-box" key={koOrder} style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                            <div>
                              <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>{getKnockoutRoundLabel(knockoutMatches, koOrder)}</h4>
                              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                                Stato: {!isRoundCurrent && !isRoundInPast ? "Da iniziare" : isRoundCurrent && !isRoundCompleteAndReadyToAdvance ? "In corso" : "Conclusa"}
                              </p>
                            </div>
                            <div>
                              {isRoundCurrent && !isTournamentComplete && (
                                <button className="btn-primary" disabled={!isRoundCompleteAndReadyToAdvance || busyAction === "advance-phase"} onClick={() => void handleAdvanceKnockoutPhase()} type="button">
                                  {isRoundCompleteAndReadyToAdvance
                                    ? "Avvia " + getKnockoutRoundLabel(knockoutMatches, knockoutRoundOrders[knockoutRoundOrders.indexOf(koOrder) + 1]).toLowerCase()
                                    : "Avanza al prossimo turno"}
                                </button>
                              )}
                              {isTournamentComplete && (
                                <button className="btn-primary" disabled={!isRoundCompleteAndReadyToAdvance || busyAction === "advance-phase"} onClick={() => void handleAdvanceKnockoutPhase()} type="button">
                                  Concludi Torneo
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {competition.competitionStage === "completed" && (
                        <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'center', background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}>
                          <strong style={{ color: 'var(--accent)' }}>Competizione conclusa</strong>
                        </div>
                      )}

                      <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderColor: 'rgba(217,83,79,0.25)' }}>
                        <div>
                          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Reset competizione</h4>
                          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                            Azzera tutti i risultati inseriti e riporta il torneo all'inizio mantenendo la configurazione attuale.
                          </p>
                        </div>
                        <div>
                          <button className="btn-danger" disabled={!canResetCompetition || busyAction === "reset-competition"} onClick={() => void handleResetCompetition()} type="button">
                            Reset Competizione
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {adminTab === "draw" && (
                <div className="admin-section fade-in">
                  <h3 style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 16 }}>Sorteggio dei gironi</h3>

                  {!competition ? (
                    <div className="admin-locked"><p>Attiva prima un’edizione da Gestisci edizioni.</p></div>
                  ) : competition.format !== "groups" ? (
                    <div className="admin-locked"><p>Il sorteggio è disponibile solo per i tornei a gironi.</p></div>
                  ) : competition.groupDrawMode !== "manual" ? (
                    <div className="admin-locked"><p>Il sorteggio è automatico. Puoi scegliere quello manuale in Modifica edizione.</p></div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                        <div>
                          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Stato Estrazione</h4>
                          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                            {manualGroupDrawReady
                              ? "Tutte le squadre sono state assegnate a un girone. Ora puoi generare il calendario."
                              : `Squadre estratte: ${competitionTeams.length - pendingDrawTeams.length}/${competitionTeams.length}.`}
                          </p>
                        </div>
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                          <button className="btn-ghost" disabled={!manualGroupDrawStatus.some((group) => group.assignedCount > 0) || busyAction === "reset-group-draw"} onClick={() => void handleResetGroupDraw()} type="button">Reset Estrazione</button>
                        </div>
                      </div>

                      {currentDrawTeam ? (
                        <section className="section-card">
                          <div className="section-head">
                            <div>
                              <p className="eyebrow">Squadra da assegnare</p>
                              <h2>{currentDrawTeam.name}</h2>
                            </div>
                          </div>
                          <div className="grid-form two-cols" style={{ marginTop: 16 }}>
                            <div className="form-group">
                              <label>Squadra non ancora assegnata</label>
                              <select value={selectedDrawTeamId} onChange={(event) => setSelectedDrawTeamId(event.target.value)}>
                                {pendingDrawTeams.map((team) => (
                                  <option key={team.id} value={team.id}>{team.name}</option>
                                ))}
                              </select>
                            </div>
                            <div className="form-group">
                              <label>Girone estratto esternamente</label>
                              <select value={manualDrawGroupId} onChange={(event) => setManualDrawGroupId(event.target.value)}>
                                <option value="">Seleziona girone</option>
                                {availableManualDrawGroups.map((groupId) => (
                                  <option key={groupId} value={groupId}>{groupId}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <p style={{ margin: 0, color: 'var(--text-muted)' }}>{teamRosterText(currentDrawTeam)}</p>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginTop: 16 }}>
                            <span style={{ color: 'var(--text-muted)' }}>Seleziona la squadra da assegnare, inserisci il girone sorteggiato esternamente e salva. I gruppi pieni non sono selezionabili.</span>
                            <button className="btn-primary" disabled={busyAction === "assign-group" || !manualDrawGroupId || !selectedDrawTeamId} onClick={() => void handleAssignCurrentTeamToGroup()} type="button">Salva Girone</button>
                          </div>
                        </section>
                      ) : (
                        <div className="stat-box" style={{ padding: '16px 20px', background: 'var(--accent-soft)', borderColor: 'var(--accent)' }}>
                          <strong style={{ color: 'var(--accent)' }}>Estrazione completata. Puoi tornare in Andamento e generare il calendario dei gironi.</strong>
                        </div>
                      )}

                      <div className="admin-selection-grid">
                        {manualGroupDrawStatus.map((group) => (
                          <section className="section-card compact-card" key={group.groupId}>
                            <div className="section-head">
                              <div>
                                <p className="eyebrow">Capienza</p>
                                <h2>{group.groupId}</h2>
                              </div>
                              <span className="status-capsule">{group.assignedCount}/{group.capacity}</span>
                            </div>
                            <div className="captain-order-list">
                              {group.teamIds.length === 0 ? (
                                <div className="admin-locked"><p>Nessuna squadra ancora estratta.</p></div>
                              ) : group.teamIds.map((teamId) => {
                                const team = competitionTeamsById.get(teamId);

                                return (
                                  <div className="captain-row" key={teamId} style={{ cursor: 'default' }}>
                                    <div className="pick-info">
                                      <h4 style={{ color: 'var(--text-primary)' }}>{team?.name ?? teamId}</h4>
                                      <p>{team ? teamRosterText(team) : 'Squadra non trovata'}</p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {adminTab === "players" && (
                <LegacyPlayersAdminPage busyAction={busyAction} deletePlayerAction={deletePlayerAction} handlePlayerImageChange={handlePlayerImageChange} handleSavePlayer={handleSavePlayer} playerForm={playerForm} players={players} setPlayerForm={setPlayerForm} />
              )}

              {adminTab === "teams" && activeCompetitionId && competition?.id === activeCompetitionId && (
                <DeadlineSettings key={activeCompetitionId} id={activeCompetitionId}
                  name={competition.name} deadline={registrationDeadline} />
              )}
              {adminTab === "teams" && (
                <TeamsAdminPage competitions={competitions} busyAction={busyAction} competition={competition} matchCount={shotoutMatches.length + knockoutMatches.length + (hasGeneratedSchedule ? 1 : 0)} onExcludeTeam={handleExcludeTeam} teams={teams} />
              )}

              {adminTab === "users" && (
                <UsersAdminPage busyAction={busyAction} currentUserId={currentUserId} handleSetUserRole={handleSetUserRole} users={users} />
              )}
            </div>
  );
}


