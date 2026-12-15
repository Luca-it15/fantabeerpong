import { useEffect, useState } from "react";
import { KnockoutBracket } from "../KnockoutBracket";
import { ShotoutBoard } from "../ShotoutBoard";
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
  groupedStandings: Record<string, GroupStanding[]>;
  overallRows: Array<Team & { wins: number }>;
  canScoreMatches: boolean;
  isAdmin: boolean;
  canViewTournamentDetails: boolean;
  busyAction: string | null;
  now: number;
  resultDrafts: Record<string, ResultDraft>;
  visibleKnockoutMatches: Match[];
  viewedKnockoutRound: number | null;
  onResultDraftChange: (matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) => void;
  onSaveResult: (match: Match) => void;
  onStartShotoutTimer: (match: Match) => void;
  getKnockoutRoundLabel: (matches: Match[], roundOrder: number | null) => string;
  teamRosterText: (team: Team) => string;
  liveMatchIds: ReadonlySet<string>;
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

  const ranked = [...teams].sort((left, right) =>
    (competition.qualificationScores[right.id] ?? -1) - (competition.qualificationScores[left.id] ?? -1)
    || left.name.localeCompare(right.name, "it")
  );

  return (
    <section className="section-card qualification-board">
      <div className="section-head">
        <div>
          <p className="eyebrow">Ranking iniziale</p>
          <h2>Qualificazioni iniziali</h2>
          <p>20 tiri, 10 bicchieri. Il punteggio determina le fasce del calendario.</p>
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
                  max="10"
                  type="number"
                  value={drafts[team.id] ?? ""}
                  onChange={(event) => setDrafts((current) => ({ ...current, [team.id]: event.target.value }))}
                />
                <button
                  className="btn-primary"
                  disabled={busyAction === `qualification-${team.id}` || drafts[team.id] === ""}
                  onClick={() => void onSave(team.id, Number(drafts[team.id]))}
                  type="button"
                >
                  Salva
                </button>
              </div>
            ) : (
              <span>{competition.qualificationScores[team.id] ?? "-"}/10</span>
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
  groupedStandings,
  overallRows,
  canScoreMatches,
  isAdmin,
  canViewTournamentDetails,
  busyAction,
  now,
  resultDrafts,
  visibleKnockoutMatches,
  viewedKnockoutRound,
  onResultDraftChange,
  onSaveResult,
  onStartShotoutTimer,
  getKnockoutRoundLabel,
  teamRosterText,
  liveMatchIds,
  onSaveQualificationScore
}: TournamentTabContentProps) {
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
        <div className="glass-card">
          <div className="glass-card-header" style={{ marginBottom: 16 }}>
            <h2>Calendario Torneo</h2>
            <p>Partite, gironi e tabellone per fase</p>
          </div>

          {!competition && <div className="admin-locked"><p>Non ci sono match da mostrare finche non viene attivata una competizione.</p></div>}

          {competition && (
            <>
              <QualificationBoard
                competition={competition}
                teams={competitionTeams}
                isAdmin={isAdmin}
                busyAction={busyAction}
                onSave={onSaveQualificationScore}
              />
              <div style={{ marginBottom: 24, padding: 12, background: "var(--panel-solid)", borderRadius: 12, border: "1px solid var(--border-light)" }}>
                <strong>Fase attiva globale: </strong>
                <span style={{ color: "var(--accent)" }}>
                  {competition.competitionStage === "groups" ? "Gironi" : competition.competitionStage === "shotout" ? "Shotout" : competition.competitionStage === "knockout" ? currentKnockoutLabel : competition.competitionStage === "completed" ? "Competizione conclusa" : "Setup"}
                </span>
              </div>

              {matches.length === 0 ? (
                competition.format === "groups" && competition.groupDrawMode === "manual" && !manualGroupDrawReady ? (
                  <div className="admin-locked"><p>L'estrazione manuale dei gironi non e ancora completata. Vai nella pagina admin Estrazione Girone prima di generare il calendario.</p></div>
                ) : (
                  <div className="admin-locked"><p>Il calendario non e stato ancora generato.</p></div>
                )
              ) : (
                <>
                  <div className="segmented-control" style={{ marginBottom: 24, overflowX: "auto", whiteSpace: "nowrap", display: "flex" }}>
                    {competition.format === "groups" && (
                      <button className={`segment ${viewedPhase === "groups" ? "active" : ""}`} onClick={() => setViewedPhase("groups")} type="button">
                        Fase campionato
                      </button>
                    )}
                    {shotoutMatches.length > 0 && (
                      <button className={`segment ${viewedPhase === "shotout" ? "active" : ""}`} onClick={() => setViewedPhase("shotout")} type="button">
                        Shotout
                      </button>
                    )}
                    {showKnockoutTabs && knockoutRoundOrders.map((roundOrder) => (
                      <button className={`segment ${viewedPhase === `ko-${roundOrder}` ? "active" : ""}`} key={roundOrder} onClick={() => setViewedPhase(`ko-${roundOrder}`)} type="button">
                        {getKnockoutRoundLabel(knockoutMatches, roundOrder)}
                      </button>
                    ))}
                  </div>

                  {viewedPhase === "groups" && (
                    <div style={{ display: "grid", gap: 20 }}>
                      {Object.entries(groupedGroupMatches).sort(([left], [right]) => left.localeCompare(right, "it")).map(([groupKey, groupMatches]) => (
                        <section className="section-card" key={groupKey}>
                          <div className="section-head">
                            <div>
                              <p className="eyebrow">Girone unico</p>
                              <h2>{groupMatches[0]?.stageLabel ?? groupKey}</h2>
                            </div>
                          </div>
                          <div style={{ display: "grid", gap: 12 }}>
                            {groupMatches.map((match) => {
                              const winnerName = match.winnerTeamId === match.homeTeamId ? match.homeTeamName : match.winnerTeamId === match.awayTeamId ? match.awayTeamName : null;

                              return (
                                <article className="bracket-match-card" key={match.id}>
                                  <div className="match-table-meta">
                                    <span>{match.tableNumber ? `Tavolo ${match.tableNumber}` : "Tavolo da assegnare"}</span>
                                    {liveMatchIds.has(match.id) && <span className="live-badge">Live</span>}
                                  </div>
                                  <div className={`bracket-team-row ${match.winnerTeamId === match.homeTeamId ? "winner" : ""}`}>
                                    <strong>{match.homeTeamName}</strong>
                                    <span>{match.status === "completed" ? match.homeScore ?? 0 : "-"}</span>
                                  </div>
                                  <div className={`bracket-team-row ${match.winnerTeamId === match.awayTeamId ? "winner" : ""}`}>
                                    <strong>{match.awayTeamName}</strong>
                                    <span>{match.status === "completed" ? match.awayScore ?? 0 : "-"}</span>
                                  </div>
                                  <div className="bracket-meta-row">
                                    <span>Match {match.pairOrder}</span>
                                    <span>{winnerName ? `Vince ${winnerName}` : "Da giocare"}</span>
                                  </div>
                                  {canScoreMatches && (liveMatchIds.has(match.id) || match.status === "completed") && match.homeTeamId && match.awayTeamId && (
                                    <div className="result-editor-inline bracket-inline-editor">
                                      <select value={resultDrafts[match.id]?.winnerTeamId ?? ""} onChange={(event) => onResultDraftChange(match.id, "winnerTeamId", event.target.value)}>
                                        <option value="">Vincente</option>
                                        <option value={match.homeTeamId}>{match.homeTeamName}</option>
                                        <option value={match.awayTeamId}>{match.awayTeamName}</option>
                                      </select>
                                      <input inputMode="numeric" min="0" placeholder="Casa" value={resultDrafts[match.id]?.home ?? ""} onChange={(event) => onResultDraftChange(match.id, "home", event.target.value)} />
                                      <input inputMode="numeric" min="0" placeholder="Ospite" value={resultDrafts[match.id]?.away ?? ""} onChange={(event) => onResultDraftChange(match.id, "away", event.target.value)} />
                                      <button className="btn-primary" disabled={busyAction === `result-${match.id}`} onClick={() => onSaveResult(match)} type="button">
                                        Salva
                                      </button>
                                    </div>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}

                  {viewedPhase === "shotout" && (
                    <ShotoutBoard
                      matches={shotoutMatches}
                      canEditResults={canScoreMatches}
                      canStartTimer={isAdmin}
                      busyAction={busyAction}
                      now={now}
                      resultDrafts={resultDrafts}
                      onDraftChange={onResultDraftChange}
                      onSaveResult={onSaveResult}
                      onStartTimer={onStartShotoutTimer}
                      liveMatchIds={liveMatchIds}
                    />
                  )}

                  {viewedKnockoutRound !== null && (
                    <KnockoutBracket
                      matches={visibleKnockoutMatches}
                      canEditResults={canScoreMatches && Boolean(competition && (competition.competitionStage === "knockout" || competition.competitionStage === "completed"))}
                      busyAction={busyAction}
                      resultDrafts={resultDrafts}
                      onDraftChange={onResultDraftChange}
                      onSaveResult={onSaveResult}
                      liveMatchIds={liveMatchIds}
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {tournamentTab === "rankings" && (
        <div className="glass-card">
          <div className="glass-card-header" style={{ marginBottom: 16 }}>
            <h2>Classifiche</h2>
            <p>Situazione attuale di gironi e torneo</p>
          </div>

          {!competition ? (
            <div className="admin-locked"><p>Attiva una competizione per visualizzare le classifiche.</p></div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              {competition.format === "groups" && Object.entries(groupedStandings).sort(([left], [right]) => left.localeCompare(right, "it")).map(([groupKey, rows]) => (
                <section className="section-card" key={groupKey}>
                  <div className="section-head">
                    <div>
                      <p className="eyebrow">Fase campionato</p>
                      <h2>Girone unico</h2>
                      <p className="ranking-elimination-note">Le posizioni dalla 17ª alla 20ª non accedono agli ottavi.</p>
                    </div>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                          <th style={{ padding: "0 0 12px 0" }}>#</th>
                          <th style={{ padding: "0 0 12px 0" }}>Squadra</th>
                          <th style={{ padding: "0 0 12px 0" }}>Pt</th>
                          <th style={{ padding: "0 0 12px 0" }}>G</th>
                          <th style={{ padding: "0 0 12px 0" }}>V</th>
                          <th style={{ padding: "0 0 12px 0" }}>P</th>
                          <th style={{ padding: "0 0 12px 0" }}>Qual.</th>
                          <th style={{ padding: "0 0 12px 0" }}>F</th>
                          <th style={{ padding: "0 0 12px 0" }}>S</th>
                          <th style={{ padding: "0 0 12px 0" }}>Diff</th>
                          <th style={{ padding: "0 0 12px 0" }}>Tie-break</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, index) => (
                          <tr
                            className={index >= 16 && index <= 19 ? "ranking-row-eliminated" : undefined}
                            key={row.teamId}
                            style={{ borderTop: "1px solid var(--border-light)" }}
                          >
                            <td style={{ padding: "12px 0" }}>{index + 1}</td>
                            <td style={{ padding: "12px 0" }}>{row.teamName}</td>
                            <td style={{ padding: "12px 0" }}>{row.points}</td>
                            <td style={{ padding: "12px 0" }}>{row.matchesPlayed}</td>
                            <td style={{ padding: "12px 0" }}>{row.wins}</td>
                            <td style={{ padding: "12px 0" }}>{row.losses}</td>
                            <td style={{ padding: "12px 0" }}>{row.qualificationScore}</td>
                            <td style={{ padding: "12px 0" }}>{row.scored}</td>
                            <td style={{ padding: "12px 0" }}>{row.conceded}</td>
                            <td style={{ padding: "12px 0" }}>{row.difference}</td>
                            <td style={{ padding: "12px 0" }}>{row.tieBreakLabel ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}

              <section className="section-card">
                <div className="section-head">
                  <div>
                    <p className="eyebrow">Torneo</p>
                    <h2>Ranking squadre</h2>
                  </div>
                </div>
                <div className="captain-order-list">
                  {overallRows.map((team, index) => (
                    <div
                      className={`captain-row${competition.format === "groups" && index >= 16 && index <= 19 ? " ranking-card-eliminated" : ""}`}
                      key={team.id}
                    >
                      <div className="pick-info">
                        <h4 style={{ color: "var(--text-primary)" }}>{index + 1}. {team.name}</h4>
                        <p>{teamRosterText(team)}</p>
                      </div>
                      <strong>{team.wins} vittorie</strong>
                    </div>
                  ))}
                </div>
              </section>

            </div>
          )}
        </div>
      )}
    </>
  );
}


