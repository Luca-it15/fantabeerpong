import { restBonuses } from "../../domain/tournament/championsLeague";
import { useContext } from "react";
import { ResultContext, ResultLabel } from "./ResultProgress";
import { useEffect, useState, type ReactNode } from "react";
import type { GroupStanding, Match } from "../../types/domain";
import { LeagueCalendar } from "./LeagueCalendar";
import { MatchBoard } from "./MatchBoard";

const matchFilters = [
  ["all", "Tutte"], ["live", "Live"], ["next", "Da giocare"], ["done", "Concluse"]
] as const;

export interface FixtureControls {
  liveMatchIds: ReadonlySet<string>;
  canEditResults: boolean;
  busyAction: string | null;
  resultDrafts: Record<string, { home?: string; away?: string; winnerTeamId?: string }>;
  onDraftChange: (matchId: string, slot: "home" | "away" | "winnerTeamId", value: string) => void;
  onSaveResult: (match: Match) => void;
}

export function FixtureCard({ match, leg, positions, liveMatchIds, canEditResults, resultDrafts, onDraftChange, onSaveResult }:
  FixtureControls & { match: Match; leg?: string; positions?: ReadonlyMap<string, number> }) {
  const live = match.status === "scheduled" && liveMatchIds.has(match.id);
  const done = match.status === "completed";
  const result = useContext(ResultContext)[match.id];
  const saving = result?.phase === "pending";
  const draft = resultDrafts[match.id];
  return (
    <article className="fixture-card">
      <MatchBoard match={match} live={live} leg={leg} positions={match.stageLabel === "Playoff" ? positions : undefined} />
      {result?.phase === "success" && <div className="result-dialog-success" role="status">✓ {result.message}</div>}
      {result?.phase === "error" && <div className="result-inline-error" role="alert">{result.message}</div>}
      {canEditResults && (live || done) && match.homeTeamId && match.awayTeamId && (
        <details className="fixture-editor" open={!done}>
          <summary>{done ? "Modifica risultato" : "Inserisci risultato"}</summary>
          <div className="fixture-form">
            <label>Vincente
              <select disabled={saving} value={draft?.winnerTeamId ?? ""} onChange={event => onDraftChange(match.id, "winnerTeamId", event.target.value)}>
                <option value="">Seleziona</option>
                <option value={match.homeTeamId}>{match.homeTeamName}</option>
                <option value={match.awayTeamId}>{match.awayTeamName}</option>
              </select>
            </label>
            <button className="btn-primary" disabled={!draft?.winnerTeamId || saving} onClick={() => onSaveResult(match)} type="button">
              <ResultLabel id={match.id}>Salva risultato</ResultLabel>
            </button>
          </div>
        </details>
      )}
    </article>
  );
}

export function FixtureSchedule({ groups, standings, liveMatchIds, renderMatch, shoutout = false }: {
  groups: Record<string, Match[]>;
  standings?: GroupStanding[];
  liveMatchIds: ReadonlySet<string>;
  renderMatch: (match: Match) => ReactNode;
  shoutout?: boolean;
}) {
  const [wide, setWide] = useState(false);
  const [showCards, setShowCards] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const canSwitch = wide && (!standings || standings.length > 0);
  const tableView = canSwitch && !showCards;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<typeof matchFilters[number][0]>("all");
  const term = query.trim().toLocaleLowerCase("it");
  const state = (match: Match) => (match.status === "completed" || match.status === "bye") ? "done" : liveMatchIds.has(match.id) ? "live" : "next";
  const blocks = Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b, "it", { numeric: true }))
    .map(([title, games]) => ({
      title,
      games: games.filter(match => [match.homeTeamName, match.awayTeamName]
        .some(name => name.toLocaleLowerCase("it").includes(term)))
    }));
  const matches = blocks.flatMap(block => block.games);
  const visible = (match: Match) => filter === "all" || state(match) === filter;
  return (
    <div className="fixture-schedule">
      <div className="fixture-tools">
        <input type="search" placeholder="Cerca una squadra" aria-label="Cerca una squadra nel calendario"
          value={query} onChange={event => setQuery(event.target.value)} />
        {canSwitch && (
          <div className="fixture-phases" role="group" aria-label="Vista calendario">
            <button type="button" aria-pressed={!showCards} onClick={() => setShowCards(false)}>{standings ? "Campionato" : "Tabella"}</button>
            <button type="button" aria-pressed={showCards} onClick={() => setShowCards(true)}>Schede</button>
          </div>
        )}
      </div>
      {restBonuses(Object.values(groups).flat()).map(({round, teamId, credited}) => {
        const name = standings?.find(row => row.teamId === teamId)?.teamName;
        return name && name.toLocaleLowerCase("it").includes(term) && <p key={round} className="stage-note">
          Blocco {round} · Riposa {name} · {credited ? "+3 punti" : "+3 punti a fine blocco"}
        </p>;
      })}
      <div className="fixture-filters" role="group" aria-label="Stato delle partite">
        {matchFilters.map(([id, label]) => (
          <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
            <span>{id === "all" ? matches.length : matches.filter(match => state(match) === id).length}</span>
            {shoutout && id === "all" ? "Tutti" : shoutout && id === "done" ? "Conclusi" : label}
          </button>
        ))}
      </div>
      {!matches.some(visible) && <p className="fixture-empty" role="status">Nessun risultato con questi filtri.</p>}
      {tableView && standings ? matches.some(visible) && (
        <LeagueCalendar standings={standings} liveMatchIds={liveMatchIds} term={term}
          blocks={blocks.map(({ title, games }) => ({ title, games: games.filter(visible) }))}
          renderMatch={renderMatch} />
      ) : blocks.map(({title, games}) => {
        const filtered = games.filter(visible);
        if (!filtered.length) return null;
        return (
          <section key={title}>
            <h3 className="fixture-block">{title}</h3>
            <div className={tableView ? "fixture-table" : "fixture-grid"}>
              {filtered.map(renderMatch)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
