import type { CSSProperties } from "react";
import type { Match } from "../types/domain";
import { normalizeText } from "../utils/text";

type ResultDrafts = Record<string, { home?: string; away?: string; winnerTeamId?: string }>;

type BracketSeries = {
  key: string;
  label: string;
  roundOrder: number;
  pairOrder: number;
  matches: Match[];
};

type BracketRound = {
  label: string;
  roundOrder: number;
  series: BracketSeries[];
};

interface KnockoutBracketProps {
  matches: Match[];
  canEditResults: boolean;
  busyAction: string | null;
  resultDrafts: ResultDrafts;
  onDraftChange: (matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) => void;
  onSaveResult: (match: Match) => void;
  liveMatchIds: ReadonlySet<string>;
}

function getSeriesWinner(series: Match[]): string | null {
  if (series.length === 0) {
    return null;
  }

  const reference = series[0];

  if (reference.status === "bye") {
    return reference.homeTeamId || reference.awayTeamId;
  }

  if (series.length === 1) {
    return reference.winnerTeamId;
  }

  if (series.some((match) => match.status !== "completed")) {
    return null;
  }

  const winCounter = new Map<string, number>();
  const scoreCounter = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) {
      return null;
    }

    winCounter.set(match.winnerTeamId, (winCounter.get(match.winnerTeamId) ?? 0) + 1);
    scoreCounter.set(match.homeTeamId, (scoreCounter.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scoreCounter.set(match.awayTeamId, (scoreCounter.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));

    if (match.leg === 2) {
      secondLegWinner = match.winnerTeamId;
    }
  }

  const [firstTeam, secondTeam] = [...scoreCounter.keys()];

  if (!firstTeam || !secondTeam) {
    return null;
  }

  const firstWins = winCounter.get(firstTeam) ?? 0;
  const secondWins = winCounter.get(secondTeam) ?? 0;

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? firstTeam : secondTeam;
  }

  const firstScore = scoreCounter.get(firstTeam) ?? 0;
  const secondScore = scoreCounter.get(secondTeam) ?? 0;

  if (firstScore !== secondScore) {
    return firstScore > secondScore ? firstTeam : secondTeam;
  }

  return secondLegWinner;
}

function buildRounds(matches: Match[]): BracketRound[] {
  const rounds = new Map<number, BracketSeries[]>();

  matches
    .filter((match) => match.stage === "knockout")
    .sort((left, right) => {
      if (left.roundOrder !== right.roundOrder) {
        return left.roundOrder - right.roundOrder;
      }
      if (left.pairOrder !== right.pairOrder) {
        return left.pairOrder - right.pairOrder;
      }
      return left.leg - right.leg;
    })
    .forEach((match) => {
      const bucket = rounds.get(match.roundOrder) ?? [];
      const seriesKey = `${match.roundOrder}-${match.pairOrder}`;
      const existing = bucket.find((item) => item.key === seriesKey);

      if (existing) {
        existing.matches.push(match);
      } else {
        bucket.push({ key: seriesKey, label: match.stageLabel, roundOrder: match.roundOrder, pairOrder: match.pairOrder, matches: [match] });
      }

      rounds.set(match.roundOrder, bucket);
    });

  return [...rounds.entries()].sort(([left], [right]) => left - right).map(([, series]) => ({
    label: series[0]?.label ?? "Turno finale",
    roundOrder: series[0]?.roundOrder ?? 0,
    series
  }));
}

function renderScore(match: Match): string {
  if (match.status === "completed") {
    return `${match.homeScore ?? 0} - ${match.awayScore ?? 0}`;
  }

  if (match.status === "bye") {
    return "BYE";
  }

  return "Da giocare";
}

function getRowScore(match: Match, slot: "home" | "away"): string {
  if (match.status !== "completed") {
    return "";
  }

  return String(slot === "home" ? match.homeScore ?? 0 : match.awayScore ?? 0);
}

export function KnockoutBracket({ matches, canEditResults, busyAction, resultDrafts, onDraftChange, onSaveResult, liveMatchIds }: KnockoutBracketProps) {
  const rounds = buildRounds(matches);

  if (rounds.length === 0) {
    return null;
  }

  return (
    <section className="bracket-shell">
      <div className="bracket-head">
        <div>
          <p className="eyebrow">Tabellone</p>
          <h3>Eliminazione diretta</h3>
        </div>
        <span>Le squadre avanzano automaticamente al turno successivo quando salvi il risultato.</span>
      </div>
      <div className="bracket-grid" style={{ "--round-count": String(rounds.length) } as CSSProperties}>
        {rounds.map((round) => (
          <div className="bracket-column" key={round.roundOrder}>
            <div className="bracket-column-head">
              <span>{round.label}</span>
            </div>
            <div className="bracket-series-list">
              {round.series.map((series) => {
                const winnerTeamId = getSeriesWinner(series.matches);
                const mainMatch = series.matches[0];

                return (
                  <article className="bracket-match-card" key={series.key}>
                    <div className={`bracket-team-row ${winnerTeamId && winnerTeamId === mainMatch.homeTeamId ? "winner" : ""}`}>
                      <strong>{normalizeText(mainMatch.homeTeamName || "Da definire")}</strong>
                      <span>{series.matches.length === 1 ? getRowScore(mainMatch, "home") : ""}</span>
                    </div>
                    <div className={`bracket-team-row ${winnerTeamId && winnerTeamId === mainMatch.awayTeamId ? "winner" : ""}`}>
                      <strong>{normalizeText(mainMatch.awayTeamName || "Da definire")}</strong>
                      <span>{series.matches.length === 1 ? getRowScore(mainMatch, "away") : ""}</span>
                    </div>

                    {series.matches.length === 1 ? (
                      <>
                        <div className="match-table-meta">
                          <span>{mainMatch.tableNumber ? `Tavolo ${mainMatch.tableNumber}` : "Tavolo da assegnare"}</span>
                          {liveMatchIds.has(mainMatch.id) && <span className="live-badge">Live</span>}
                        </div>
                        <div className="bracket-meta-row">
                          <span>Match {series.pairOrder}</span>
                          <span>{mainMatch.status === "bye" ? "Passa automaticamente" : mainMatch.status === "completed" ? `${mainMatch.homeScore} - ${mainMatch.awayScore}` : "Da giocare"}</span>
                        </div>
                      </>
                    ) : (
                      <div className="bracket-leg-list">
                        {series.matches.map((match) => (
                          <div className="bracket-leg-row" key={match.id}>
                            <span>Leg {match.leg} · {match.tableNumber ? `Tavolo ${match.tableNumber}` : "Tavolo da assegnare"} {liveMatchIds.has(match.id) && <span className="live-badge">Live</span>}</span>
                            <span>{renderScore(match)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {canEditResults ? (
                      <div className="bracket-editor-list">
                        {series.matches.filter((match) => match.status !== "bye" && (liveMatchIds.has(match.id) || match.status === "completed") && match.homeTeamId && match.awayTeamId).map((match) => (
                          <div className="bracket-editor-inline-wrap" key={match.id}>
                            <span>{series.matches.length > 1 ? `Leg ${match.leg}` : "Risultato"}</span>
                            <div className="result-editor-inline bracket-inline-editor">
                              <select value={resultDrafts[match.id]?.winnerTeamId ?? ""} onChange={(event) => onDraftChange(match.id, "winnerTeamId", event.target.value)}>
                                <option value="">Vincente</option>
                                <option value={match.homeTeamId ?? ""}>{normalizeText(match.homeTeamName)}</option>
                                <option value={match.awayTeamId ?? ""}>{normalizeText(match.awayTeamName)}</option>
                              </select>
                              <input inputMode="numeric" min="0" placeholder="Casa" value={resultDrafts[match.id]?.home ?? ""} onChange={(event) => onDraftChange(match.id, "home", event.target.value)} />
                              <input inputMode="numeric" min="0" placeholder="Ospite" value={resultDrafts[match.id]?.away ?? ""} onChange={(event) => onDraftChange(match.id, "away", event.target.value)} />
                              <button className="btn-primary" disabled={busyAction === `result-${match.id}`} onClick={() => onSaveResult(match)} type="button">
                                Salva
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
