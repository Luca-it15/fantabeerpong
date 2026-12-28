import { useContext } from "react";
import { ResultContext, ResultLabel } from "../features/matches/ResultProgress";
import { TableBadge } from "../features/matches/LiveTables";
﻿import { useEffect, useState } from "react";
import type { Match } from "../types/domain";
import { FixtureSchedule, type FixtureControls } from "../features/matches/FixtureSchedule";

interface ShotoutBoardProps extends FixtureControls {
  matches: Match[];
  canStartTimer: boolean;
  onStartTimer: (match: Match) => void;
}

function ShotoutTimer({ match }: { match: Match }) {
  const [now, setNow] = useState(Date.now);
  const endsAt = match.timerStartedAt && match.timerDurationSeconds
    ? Date.parse(match.timerStartedAt) + match.timerDurationSeconds * 1000
    : NaN;
  const end = Number.isFinite(endsAt) ? endsAt : null;
  const remaining = end === null ? (match.timerDurationSeconds ?? 60) : Math.max(0, Math.ceil((end - now) / 1000));

  useEffect(() => {
    if (end === null || end <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(1000, Math.max(0, end - Date.now())));
    return () => window.clearTimeout(timer);
  }, [end, now]);

  const expired = remaining === 0;
  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
  const seconds = String(remaining % 60).padStart(2, "0");
  return (
    <div className={`shotout-timer ${expired ? "expired" : ""}`}>
      <strong>{minutes}:{seconds}</strong>
      <span>{expired ? "Tempo scaduto" : end === null ? "Timer pronto" : "Timer attivo"}</span>
    </div>
  );
}

export function ShotoutBoard({ matches, canEditResults, canStartTimer, busyAction, resultDrafts, onDraftChange, onSaveResult, onStartTimer, liveMatchIds }: ShotoutBoardProps) {
  const groups: Record<string, Match[]> = {};
  for (const match of matches) {
    const title = match.stageLabel || "Shoutout";
    (groups[title] ??= []).push(match);
  }

  const results = useContext(ResultContext);
  function renderAttempt(match: Match) {
    const saving = results[match.id]?.phase === "pending";
    const done = match.status === "completed";
    const live = !done && liveMatchIds.has(match.id);
    const draft = resultDrafts[match.id]?.home ?? "";
    return (
      <article className="fixture-card shoot-attempt" key={match.id}>
        <div className="fixture-meta">
          <span>Turno {match.pairOrder}</span>
          {(live || done) && match.tableNumber && <TableBadge number={match.tableNumber} />}
          <span className="fixture-state" data-state={done ? "done" : live ? "live" : "next"}>
            {done ? "Concluso" : live ? "Live" : "Da giocare"}
          </span>
        </div>
        <div className="fixture-side">
          <span className="fixture-monogram" aria-hidden="true">{match.homeTeamName.slice(0, 2).toLocaleUpperCase("it")}</span>
          <strong>{match.homeTeamName}</strong>
          {done ? <b>{match.homeScore ?? "–"}</b> : <ShotoutTimer key={match.timerStartedAt} match={match} />}
        </div>
        {canStartTimer && live && (
          <button className="btn-primary shoot-start" disabled={saving || busyAction === `timer-${match.id}`}
            onClick={() => onStartTimer(match)} type="button">
            {match.timerStartedAt ? "Riavvia timer" : "Avvia timer"}
          </button>
        )}
        {canEditResults && (live || done) && match.homeTeamId && (
          <details className="fixture-editor" open={live}>
            <summary>{done ? "Modifica punteggio" : "Inserisci punteggio"}</summary>
            <div className="shoot-score">
              <input aria-label={`Punteggio ${match.homeTeamName}`} type="number" inputMode="numeric"
                disabled={saving} min="0" placeholder="Punteggio" value={draft}
                onChange={event => onDraftChange(match.id, "home", event.target.value)} />
              <button type="button" className="btn-primary" disabled={draft === "" || saving || busyAction === `timer-${match.id}`}
                onClick={() => onSaveResult(match)}><ResultLabel id={match.id}>Salva</ResultLabel></button>
            </div>
          </details>
        )}
      </article>
    );
  }

  return (
    <section className="shoot-stage">
      <p>Ogni squadra ha 60 secondi per risolvere lo spareggio.</p>
      <FixtureSchedule shoutout groups={groups} liveMatchIds={liveMatchIds} renderMatch={renderAttempt} />
    </section>
  );
}
