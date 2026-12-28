import { useEffect, useState, type ReactNode } from "react";
import type { Team } from "../../types/domain";
import { suggestTeams, teamRoster, type HistorySource, type HistoryRequest, type HistoryChoice } from "../../domain/teams/teamHistory";
import { requestHistory, reviewHistory, watchHistory } from "../../services/teamHistoryService";

type RecordStats = NonNullable<HistoryRequest["stats"]>;

export function HistoryTotals({ records }: { records: RecordStats[] }) {
  if (!records.length) return null;
  const totals = records.reduce((sum, stats) => ({
    played: sum.played + stats.played, wins: sum.wins + stats.wins,
    losses: sum.losses + stats.losses, draws: sum.draws + stats.draws
  }), { played: 0, wins: 0, losses: 0, draws: 0 });
  return (
    <div className="history-totals">
      {Object.entries({ Partite: totals.played, Vittorie: totals.wins, Sconfitte: totals.losses, Pareggi: totals.draws })
        .map(([label, count]) => <div key={label}><strong>{count}</strong>{label}</div>)}
    </div>
  );
}

export function RecordLine({ stats }: { stats: RecordStats }) {
  return (
    <p>{stats.played} {stats.played === 1 ? "partita" : "partite"} · {stats.wins} {stats.wins === 1 ? "vittoria" : "vittorie"}
      {stats.placement && <strong> · 🏆 {stats.placement}° posto</strong>}
    </p>
  );
}

function SourceName({ source }: { source: HistorySource }) {
  return <span><strong>{source.team.name}</strong> · {source.edition}<small>{teamRoster(source.team)}</small></span>;
}

function resolve(sources: HistorySource[], item: HistoryChoice) {
  return sources.find(s => s.editionId === item.editionId && s.team.id === item.sourceId);
}

type PickerProps = {
  sources: HistorySource[];
  name: string;
  choices: HistoryChoice[];
  change: (choices: HistoryChoice[]) => void;
};

const pageSize = 5;

function HistorySearch({ sources, name, render }: {
  sources: HistorySource[];
  name: string;
  render: (source: HistorySource) => ReactNode;
}) {
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState("");
  const [edition, setEdition] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const editions = new Map(sources.map(s => [s.editionId, s.edition]));
  const filter = editions.has(edition) ? edition : "";
  const pool = manual && filter ? sources.filter(s => s.editionId === filter) : sources;
  const results = manual && !query.trim() ? pool : suggestTeams(pool, manual ? query : name);

  if (!sources.length) return null;
  return (
    <div className="history-search">
      <button type="button" className="btn-ghost" aria-expanded={manual}
        onClick={() => { setManual(!manual); setLimit(pageSize); }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        {manual ? "Chiudi ricerca" : "Cerca con il vecchio nome"}
      </button>
      {manual && (
        <>
          <label>Nome usato in passato
            <input type="search" placeholder="Anche solo una parte del nome" value={query} autoComplete="off"
              onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
              onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} />
          </label>
          {editions.size > 1 && (
            <select aria-label="Filtra per edizione" value={filter}
              onChange={event => { setEdition(event.target.value); setLimit(pageSize); }}>
              <option value="">Tutte le edizioni</option>
              {Array.from(editions, ([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          )}
          <small role="status">{query.trim().length === 1 ? "Scrivi almeno due caratteri."
            : !results.length ? "Nessuna squadra trovata. Prova con un altro nome."
            : results.length === 1 ? "Una squadra trovata" : results.length + " squadre trovate"}</small>
        </>
      )}
      {results.slice(0, limit).map(render)}
      {results.length > limit && (
        <button type="button" className="btn-ghost" onClick={() => setLimit(limit + pageSize)}>Mostra altre squadre</button>
      )}
    </div>
  );
}

export function HistoryPicker({ sources, name, choices, change }: PickerProps) {
  if (!sources.length) return null;
  const available = sources.filter(s => !choices.some(c => c.editionId === s.editionId));
  function option(source: HistorySource, checked: boolean) {
    const { editionId, team } = source;
    return (
      <label className="history-option" key={editionId + team.id}>
        <input type="checkbox" checked={checked} onChange={() => {
          const next = choices.filter(c => c.editionId !== editionId);
          if (!checked) next.push({ editionId, sourceId: team.id });
          change(next);
        }} />
        <SourceName source={source} />
      </label>
    );
  }
  return (
    <fieldset className="history-picker">
      <legend>Hai già partecipato?</legend>
      <p>Seleziona la tua squadra per ogni edizione. Alla registrazione invieremo le richieste agli admin. Puoi farlo anche dopo.</p>
      {choices.length > 0 && <strong>Selezioni da inviare</strong>}
      {choices.map(choice => {
        const source = resolve(sources, choice);
        return source && option(source, true);
      })}
      <HistorySearch sources={available} name={name} render={source => option(source, false)} />
    </fieldset>
  );
}

function useHistory(id: string, teamId: string | null) {
  const [rows, setRows] = useState<HistoryRequest[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setRows(null);
    setError("");
    return watchHistory(id, teamId, setRows, () => setError("Impossibile caricare le richieste di collegamento."));
  }, [id, teamId]);
  async function run(action: () => Promise<void> | void) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(e instanceof Error && e.name === "Error" ? e.message : "Operazione non riuscita. Controlla se la richiesta è già stata gestita."); }
    finally { setBusy(false); }
  }
  const feedback = error ? <p role="alert" className="feedback-banner error">{error}</p>
    : !rows ? <p role="status">Caricamento richieste…</p> : null;
  return { rows, busy, run, feedback };
}

type HistoryProps = { id: string; sources: HistorySource[] };

export function TeamHistory({ id, sources, team }: HistoryProps & { team: Team }) {
  const { rows, busy, run, feedback } = useHistory(id, team.id);
  const approved = (rows ?? []).filter(row => row.status === "approved" && row.stats);
  const available = sources.filter(s => !rows?.some(r =>
    r.editionId === s.editionId && (r.status !== "rejected" || r.sourceId === s.team.id)
  ));
  function submit(source: HistorySource) {
    return run(() => requestHistory(id, team.id, { editionId: source.editionId, sourceId: source.team.id }));
  }
  return (
    <section className="glass-card team-history">
      <h2>Storico squadra</h2>
      {feedback}
      <HistoryTotals records={approved.flatMap(row => row.stats ? [row.stats] : [])} />
      {rows?.map(row => {
        const source = resolve(sources, row);
        return (
          <div className="history-option" key={row.editionId}>
            <div>
              {source && <SourceName source={source} />}
              {row.status === "approved" && row.stats ? (
                <RecordLine stats={row.stats} />
              ) : <p role="status">{row.status === "pending" ? "In attesa di approvazione" : "Richiesta rifiutata"}</p>}
            </div>
            {source && row.status === "rejected" && (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => void submit(source)}>
                Invia di nuovo
              </button>
            )}
          </div>
        );
      })}
      {rows && available.length > 0 && (
        <>
          <p>Hai cambiato nome? Cerca la squadra delle edizioni passate e richiedi il collegamento agli admin.</p>
          <HistorySearch sources={available} name={team.name} render={source => (
            <div className="history-option" key={source.editionId + source.team.id}>
              <SourceName source={source} />
              <button type="button" className="btn-ghost" disabled={busy}
                onClick={() => void submit(source)}>
                Richiedi collegamento
              </button>
            </div>
          )} />
        </>
      )}
    </section>
  );
}

export function HistoryAdmin({ id, teams, sources }: HistoryProps & { teams: Team[] }) {
  const { rows, busy, run, feedback } = useHistory(id, null);
  return (
    <section className="glass-card team-history">
      <h2>Collegamenti squadre</h2>
      {feedback}
      {rows?.length === 0 && <p>Nessuna richiesta in attesa.</p>}
      {rows?.map(row => {
        const team = teams.find(t => t.id === row.teamId);
        const source = resolve(sources, row);
        const member = team?.memberSnapshots?.find(m => m.userId === row.requesterId);
        return (
          <article className="history-review" key={row.teamId + row.editionId}>
            <strong>{team?.name ?? "Squadra rimossa"}</strong>
            <p>{team && teamRoster(team)}</p>
            <small>Richiesta di {member?.displayName || "giocatore non disponibile"}</small>
            <p>Vuole collegare</p>
            {source ? <SourceName source={source} /> : <p>Squadra storica non disponibile</p>}
            <div className="registration-actions">
              <button className="btn-primary" disabled={busy || !team || !source || !team.memberIds?.includes(row.requesterId)}
                onClick={() => void run(() => reviewHistory(id, row, true))}>Approva</button>
              <button className="btn-ghost" disabled={busy} onClick={() => void run(() => reviewHistory(id, row, false))}>Rifiuta</button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
