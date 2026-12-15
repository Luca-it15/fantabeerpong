import type { Match } from "../types/domain";

type ResultDrafts = Record<string, { home?: string; away?: string; winnerTeamId?: string }>;

interface ShotoutBoardProps {
  matches: Match[];
  canEditResults: boolean;
  canStartTimer: boolean;
  busyAction: string | null;
  now: number;
  resultDrafts: ResultDrafts;
  onDraftChange: (matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) => void;
  onSaveResult: (match: Match) => void;
  onStartTimer: (match: Match) => void;
  liveMatchIds: ReadonlySet<string>;
}

function formatRemaining(match: Match, now: number): string {
  if (!match.timerStartedAt || !match.timerDurationSeconds) {
    return "01:00";
  }

  const endsAt = new Date(match.timerStartedAt).getTime() + match.timerDurationSeconds * 1000;
  const remainingMs = Math.max(0, endsAt - now);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function isTimerExpired(match: Match, now: number): boolean {
  if (!match.timerStartedAt || !match.timerDurationSeconds) {
    return false;
  }

  return new Date(match.timerStartedAt).getTime() + match.timerDurationSeconds * 1000 <= now;
}

export function ShotoutBoard({ matches, canEditResults, canStartTimer, busyAction, now, resultDrafts, onDraftChange, onSaveResult, onStartTimer, liveMatchIds }: ShotoutBoardProps) {
  const groups = matches.reduce<Record<string, Match[]>>((accumulator, match) => {
    const key = match.groupId ?? match.stageLabel;
    accumulator[key] = accumulator[key] ?? [];
    accumulator[key].push(match);
    return accumulator;
  }, {});

  return (
    <section className="shotout-shell">
      <div className="shotout-head">
        <div>
          <p className="eyebrow">Spareggio</p>
          <h3>Fase Shoutout</h3>
        </div>
        <span>Le squadre a pari punti campionato e pari punteggio qualificazione giocano un turno ciascuna da 60 secondi.</span>
      </div>

      <div className="shotout-grid">
        {Object.entries(groups).map(([groupId, groupMatches]) => (
          <article className="shotout-card" key={groupId}>
            <div className="shotout-card-head">
              <div>
                <strong>{groupMatches[0]?.stageLabel ?? `Shoutout ${groupId}`}</strong>
                <p>Ogni squadra ha un turno da 60 secondi; il punteggio determina l'ordine definitivo in classifica.</p>
              </div>
            </div>

            <div className="shotout-list">
              {groupMatches.map((match) => {
                const expired = isTimerExpired(match, now);

                return (
                  <div className="shotout-match" key={match.id}>
                    <div className="match-table-meta">
                      <span>{match.tableNumber ? `Tavolo ${match.tableNumber}` : "Tavolo da assegnare"}</span>
                      {liveMatchIds.has(match.id) && <span className="live-badge">Live</span>}
                    </div>
                    <div className="shotout-match-head">
                      <div>
                        <h4>Turno {match.pairOrder}: {match.homeTeamName}</h4>
                        <p>{match.status === "completed" ? `Punteggio: ${match.homeScore}` : "Da giocare"}</p>
                      </div>
                      <div className={`shotout-timer ${expired ? "expired" : ""}`}>
                        <strong>{formatRemaining(match, now)}</strong>
                        <span>{expired ? "Tempo scaduto" : match.timerStartedAt ? "Timer attivo" : "Timer pronto"}</span>
                      </div>
                    </div>

                    <div className="shotout-actions">
                      {canStartTimer && liveMatchIds.has(match.id) && match.status !== "completed" && (
                        <button className="btn-danger" disabled={busyAction === `timer-${match.id}`} onClick={() => onStartTimer(match)} type="button">
                          Avvia Timer 1:00
                        </button>
                      )}

                      {match.status === "completed" ? (
                        <div className="status-text">Punteggio registrato</div>
                      ) : (
                        <div className="status-text">In attesa di risultato</div>
                      )}
                    </div>

                    {canEditResults && (liveMatchIds.has(match.id) || match.status === "completed") && match.homeTeamId && (
                      <div className="result-editor-inline shotout-editor">
                        <input inputMode="numeric" min="0" placeholder={`Punteggio ${match.homeTeamName}`} value={resultDrafts[match.id]?.home ?? ""} onChange={(event) => onDraftChange(match.id, "home", event.target.value)} />
                        <button className="btn-primary" disabled={busyAction === `result-${match.id}`} onClick={() => onSaveResult(match)} type="button">
                          Salva
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
