import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from "react";
import type { AppUser, Match, Player, Team, TournamentSettings, UserRole } from "../../types/domain";
import { getGroupDrawStatus, getKnockoutRoundLabel, isKnockoutRoundComplete, sanitizeGroupDrawAssignments } from "../../utils/tournament";
import { teamRosterText } from "../../utils/teamDisplay";
import { LegacyPlayersAdminPage } from "../../features/admin/LegacyPlayersAdminPage";
import { TeamsAdminPage } from "../../features/admin/TeamsAdminPage";
import { UsersAdminPage } from "../../features/admin/UsersAdminPage";

type AdminTab = "competitions" | "progress" | "draw" | "players" | "teams" | "users";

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
  competitionForm: TournamentSettings;
  setCompetitionForm: Dispatch<SetStateAction<TournamentSettings>>;
  handleSaveCompetition: () => Promise<void>;
  competitions: TournamentSettings[];
  activeCompetitionId: string | null;
  handleActivateCompetition: (competitionId: string) => Promise<void>;
  canRolloverEdition: boolean;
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

export function AdminTabContent({
  adminTab,
  setAdminTab,
  adminStep,
  setAdminStep,
  competition,
  creatingCompetition,
  startNewCompetition,
  competitionForm,
  setCompetitionForm,
  handleSaveCompetition,
  competitions,
  activeCompetitionId,
  handleActivateCompetition,
  canRolloverEdition,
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

  return (
            <div className="glass-card">
              <div className="glass-card-header" style={{ marginBottom: 16 }}>
                <h2>Admin Panel</h2>
                <p>Gestione competizione, calendario, anagrafiche e ruoli</p>
              </div>

              <div className="segmented-control" style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap' }}>
                <button className={`segment ${adminTab === "competitions" ? "active" : ""}`} onClick={() => setAdminTab("competitions")} type="button">Competizioni</button>
                <button className={`segment ${adminTab === "progress" ? "active" : ""}`} onClick={() => setAdminTab("progress")} type="button">Andamento</button>
                <button className={`segment ${adminTab === "draw" ? "active" : ""}`} onClick={() => setAdminTab("draw")} type="button">Estrazione Girone</button>
                <button className={`segment ${adminTab === "players" ? "active" : ""}`} onClick={() => setAdminTab("players")} type="button">Giocatori</button>
                <button className={`segment ${adminTab === "teams" ? "active" : ""}`} onClick={() => setAdminTab("teams")} type="button">Iscrizioni</button>
                <button className={`segment ${adminTab === "users" ? "active" : ""}`} onClick={() => setAdminTab("users")} type="button">Ruoli</button>
              </div>

              {adminTab === "competitions" && (
                <div className="admin-section fade-in">
                  <h3 style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 16 }}>Gestione Competizioni</h3>

                  <div style={{ display: 'flex', gap: 16, marginBottom: 32, flexWrap: 'wrap' }}>
                    <button className="btn-primary" onClick={() => { startNewCompetition(); setAdminStep(1); }} type="button">Crea Nuova Competizione</button>
                    {competition && !creatingCompetition && (
                      <button className="btn-ghost" onClick={() => setAdminStep(1)} type="button">Modifica Competizione Attiva</button>
                    )}
                    {canRolloverEdition && (
                      <button className="btn-primary" disabled={busyAction === "rollover-edition"} onClick={() => void handleRolloverEdition()} type="button">
                        Archivia 10ª e crea 11ª edizione
                      </button>
                    )}
                  </div>

                  {canRolloverEdition && (
                    <div className="stat-box" style={{ marginBottom: 24, borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
                      <h4 style={{ margin: '0 0 6px', color: 'var(--accent)' }}>Cambio edizione disponibile</h4>
                      <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                        La competizione è conclusa. Il passaggio conserva tutti i dati della 10ª edizione, crea i due podi nella Hall of Fame e attiva una 11ª edizione vuota con le stesse regole.
                      </p>
                    </div>
                  )}

                  {(creatingCompetition || competition) && (
                    <div style={{ background: 'rgba(255,255,255,0.02)', padding: 24, borderRadius: 16, border: '1px solid var(--border-light)', marginBottom: 24 }}>
                      <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
                        <span className={`status-capsule ${adminStep === 1 ? "highlight" : ""}`} onClick={() => setAdminStep(1)} style={{ cursor: 'pointer' }}>1. Dati base</span>
                        <span className={`status-capsule ${adminStep === 2 ? "highlight" : ""}`} onClick={() => setAdminStep(2)} style={{ cursor: 'pointer' }}>2. Formato</span>
                        <span className={`status-capsule ${adminStep === 3 ? "highlight" : ""}`} onClick={() => setAdminStep(3)} style={{ cursor: 'pointer' }}>3. Squadre</span>
                        <span className={`status-capsule ${adminStep === 4 ? "highlight" : ""}`} onClick={() => setAdminStep(4)} style={{ cursor: 'pointer' }}>4. Riepilogo</span>
                      </div>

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
                            <label>Formato Torneo</label>
                            <select value={competitionForm.format} onChange={(event) => setCompetitionForm((current) => ({ ...current, format: event.target.value as TournamentSettings["format"], matchMode: "single", teamsAdvancing: event.target.value === "groups" ? 12 : current.teamsAdvancing, groupDrawMode: "automatic", groupDrawAssignments: {} }))}>
                              <option value="groups">Formato Champions · Girone unico</option>
                              <option value="knockout">Eliminazione Diretta</option>
                            </select>
                          </div>
                          {competitionForm.format === "knockout" && <div className="form-group">
                            <label>Modalita Match</label>
                            <select value={competitionForm.matchMode} onChange={(event) => setCompetitionForm((current) => ({ ...current, matchMode: event.target.value as TournamentSettings["matchMode"] }))}>
                              <option value="single">Partita Secca</option>
                              <option value="double">Andata e Ritorno</option>
                            </select>
                          </div>}
                          {competitionForm.format === "groups" && (
                            <>
                              <div className="form-group"><label>Fase campionato</label><input value="20 squadre · 3 partite · 30 match" disabled /></div>
                              <div className="form-group"><label>Fase finale</label><input value="Prime 16 agli ottavi · partite secche" disabled /></div>
                              <div className="form-group">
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
                                    ? "Le assegnazioni dovranno essere completate nella pagina Estrazione Girone prima di generare il calendario."
                                    : "Gli abbinamenti verranno generati automaticamente in base ai punteggi di qualificazione."}
                                </span>
                              </div>
                            </>
                          )}
                          <div className="form-group"><label>Bicchieri Gironi</label><input type="number" min="1" value={competitionForm.cupsGroups || 6} onChange={(event) => setCompetitionForm((current) => ({ ...current, cupsGroups: Number(event.target.value) }))} /></div>
                          <div className="form-group"><label>Bicchieri Eliminazione</label><input type="number" min="1" value={competitionForm.cupsKnockout || 10} onChange={(event) => setCompetitionForm((current) => ({ ...current, cupsKnockout: Number(event.target.value) }))} /></div>
                          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(1)} type="button">Indietro</button>
                            <button className="btn-primary" onClick={() => setAdminStep(3)} type="button">Avanti</button>
                          </div>
                        </div>
                      )}

                      {adminStep === 3 && (
                        <div className="fade-in">
                          <label style={{ display: 'block', marginBottom: 12 }}>Squadre confermate e complete ({setupCompetitionTeams.length})</label>
                          <p className="stage-note">Il sorteggio include solo le squadre di questa edizione con quota confermata e due giocatori.</p>
                          <div className="pick-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                            {setupCompetitionTeams.map((team) => (
                              <div className="pick-card selected" key={team.id} style={{ padding: 12 }}>
                                <div className="pick-info"><h4 style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>{team.name}</h4></div>
                              </div>
                            ))}
                          </div>
                          <div className="form-group">
                            <label>Numero tavoli</label>
                            <input type="number" min="1" step="1" value={competitionForm.tableCount} onChange={(event) => setCompetitionForm((current) => ({ ...current, tableCount: Number(event.target.value) }))} />
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(2)} type="button">Indietro</button>
                            <button className="btn-primary" onClick={() => setAdminStep(4)} type="button">Avanti</button>
                          </div>
                        </div>
                      )}

                      {adminStep === 4 && (
                        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                          <p>Controlla di aver compilato tutto. L'attivazione o la modifica aggiornera le impostazioni di questa competizione.</p>
                          <p><strong>Tavoli:</strong> {competitionForm.tableCount}</p>
                          {competitionForm.format === "groups" && (
                            <p><strong>Estrazione gironi:</strong> {competitionForm.groupDrawMode === "manual" ? "Manuale" : "Automatica"}</p>
                          )}
                          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                            <button className="btn-ghost" onClick={() => setAdminStep(3)} type="button">Indietro</button>
                            <button className="btn-primary" disabled={busyAction === "save-competition"} onClick={() => void handleSaveCompetition()} type="button">
                              {creatingCompetition ? "Conferma e Crea" : "Salva Modifiche"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gap: 12 }}>
                    {competitions.map((item) => {
                      const isActive = item.id === activeCompetitionId;
                      return (
                        <div className="stat-box" key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0' }}>{item.name}</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Dal {formatDateTime(item.competitionStartAt)} al {formatDateTime(item.competitionEndAt)}</p>
                          </div>
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                            {isActive && <span className="status-capsule highlight">Attiva</span>}
                            {!isActive && <button className="btn-ghost" onClick={() => void handleActivateCompetition(item.id)} type="button">Attiva</button>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {adminTab === "progress" && (
                <div className="admin-section fade-in">
                  <h3 style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 16 }}>Andamento della Competizione</h3>

                  {!competition ? (
                    <div className="admin-locked"><p>Attiva prima una competizione dalla tab Competizioni.</p></div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                        <div>
                          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Calendario</h4>
                          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                            {manualGroupDrawIncomplete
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
                                  ? "Il torneo è avviato: ogni tavolo libero riceve automaticamente la prossima partita, in ordine di blocco."
                                  : "Avvia il torneo per assegnare automaticamente le prime partite ai tavoli disponibili."}
                              </p>
                            </div>
                            {competition.tournamentStartedAt
                              ? <span className="status-capsule highlight">Torneo avviato</span>
                              : <button className="btn-primary" disabled={busyAction === "start-tournament"} onClick={() => void handleStartTournament()} type="button">Avvia torneo</button>}
                          </div>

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
                                    {match.tableNumber ? `Tavolo ${match.tableNumber}` : "Assegnazione automatica"}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {competition.format === "groups" && competition.groupDrawMode === "manual" && (
                        <div className="stat-box" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                          <div>
                            <h4 style={{ margin: '0 0 4px 0', fontSize: '1.1rem' }}>Estrazione Girone</h4>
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
                                Stato: {!isRoundCurrent && !isRoundInPast ? "Da iniziare" : isRoundCurrent ? "In corso" : "Conclusa"}
                              </p>
                            </div>
                            <div>
                              {isRoundCurrent && !isTournamentComplete && (
                                <button className="btn-primary" disabled={!isRoundCompleteAndReadyToAdvance || busyAction === "advance-phase"} onClick={() => void handleAdvanceKnockoutPhase()} type="button">
                                  Avanza al prossimo turno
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
                  <h3 style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 16 }}>Estrazione Girone</h3>

                  {!competition ? (
                    <div className="admin-locked"><p>Attiva prima una competizione dalla tab Competizioni.</p></div>
                  ) : competition.format !== "groups" ? (
                    <div className="admin-locked"><p>L'estrazione dei gironi e disponibile solo per le competizioni con fase a gironi.</p></div>
                  ) : competition.groupDrawMode !== "manual" ? (
                    <div className="admin-locked"><p>Per questa competizione l'estrazione dei gironi e automatica. Il comportamento resta quello attuale.</p></div>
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

              {adminTab === "teams" && (
                <TeamsAdminPage busyAction={busyAction} competition={competition} matchCount={shotoutMatches.length + knockoutMatches.length + (hasGeneratedSchedule ? 1 : 0)} onExcludeTeam={handleExcludeTeam} teams={teams} />
              )}

              {adminTab === "users" && (
                <UsersAdminPage busyAction={busyAction} currentUserId={currentUserId} handleSetUserRole={handleSetUserRole} users={users} />
              )}
            </div>
  );
}


