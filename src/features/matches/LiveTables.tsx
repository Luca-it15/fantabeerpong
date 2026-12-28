import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import type { TableAnnouncement } from "../../domain/tournament/tableAnnouncements";
import type { Match, TournamentSettings } from "../../types/domain";
import "./liveScreen.css";

const colors = new Map([
  ["Blu", "#2563eb"], ["Rosso", "#dc2626"], ["Verde", "#16934b"], ["Giallo", "#facc15"],
  ["Viola", "#8b5cf6"], ["Arancione", "#f97316"], ["Rosa", "#ec4899"], ["Azzurro", "#38bdf8"],
  ["Nero", "#101827"], ["Bianco", "#ffffff"], ["Turchese", "#14b8a6"], ["Grigio", "#94a3b8"]
]);

export const TableContext = createContext<TournamentSettings | null>(null);
export const TableAlerts = createContext<{
  announcements: TableAnnouncement[];
  dismiss: (id: string) => void;
}>({ announcements: [], dismiss: () => {} });

export function TableBadge({ number, compact, settings }: {
  number: number;
  compact?: boolean;
  settings?: TournamentSettings;
}) {
  const competition = useContext(TableContext);
  const name = (settings ?? competition)?.tableColors?.[number] ?? "";
  const color = colors.get(name);
  return <span className={compact ? "table-badge compact" : "table-badge"}>
    {color && <i aria-hidden="true" style={{ backgroundColor: color }} />}
    {compact ? "T" : "Tavolo "}{number}{color && " · " + name}
  </span>;
}

export function TableConfiguration({ draft, setDraft }: {
  draft: TournamentSettings;
  setDraft: Dispatch<SetStateAction<TournamentSettings>>;
}) {
  const [limit, setLimit] = useState(24);
  return <section className="table-config">
    <div className="table-grid">
      <label>Numero tavoli
        <input type="number" min="1" step="1" value={draft.tableCount || ""}
          onChange={event => {
            const tableCount = Number(event.target.value);
            setDraft(prev => ({ ...prev, tableCount }));
          }} />
      </label>
    </div>
    {draft.tableCount > 1 && <button className="btn-ghost" type="button" onClick={() => {
      const palette = [...colors.keys()];
      setDraft(prev => ({ ...prev, tableColors: {
        ...prev.tableColors,
        ...Object.fromEntries(palette.slice(0, prev.tableCount).map((name, i) => [i + 1, name]))
      } }));
    }}>Assegna colori automatici</button>}
    {draft.tournamentStartedAt && <p>Puoi rimuovere solo tavoli liberi. I nuovi tavoli ricevono le partite disponibili del turno attivo.</p>}
    <p>Un incontro per tavolo. Chi ha giocato meno ha la precedenza. Chi ha appena finito rigioca subito solo se non ci sono alternative.</p>
    <div className="table-grid">
      {Number.isInteger(draft.tableCount) && draft.tableCount > 0 && Array.from({ length: Math.min(limit, draft.tableCount) }, (_, index) => {
        const number = index + 1;
        return <label key={number}>
          <TableBadge number={number} settings={draft} />
          <select aria-label={"Colore tavolo " + number} value={draft.tableColors?.[number] ?? ""}
            onChange={event => {
              const color = event.target.value;
              setDraft(prev => ({ ...prev, tableColors: { ...prev.tableColors, [number]: color } }));
            }}>
            <option value="">Senza colore</option>
            {[...colors.keys()].map(name => <option key={name}>{name}</option>)}
          </select>
        </label>;
      })}
    </div>
    {draft.tableCount > limit && <button className="btn-ghost" type="button" onClick={() => setLimit(limit + 24)}>Altri tavoli</button>}
  </section>;
}

function TableScreen({ competition, tables }: { competition: TournamentSettings; tables: (Match | undefined)[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { announcements, dismiss } = useContext(TableAlerts);
  const alerts = announcements.filter(a => {
    const match = tables[a.tableNumber - 1];
    return match && a.id === a.tableNumber + "-" + match.id;
  }).reverse();
  const [position, setPosition] = useState(0);
  const latest = alerts[0]?.id;
  const current = alerts.length ? alerts[position % alerts.length] : undefined;
  useEffect(() => setPosition(0), [latest, open]);
  useEffect(() => {
    if (!open || alerts.length < 2) return;
    const id = window.setInterval(() => setPosition(i => (i + 1) % alerts.length), 7000);
    return () => window.clearInterval(id);
  }, [open, latest, alerts.length]);
  useEffect(() => {
    const modal = dialog.current;
    const panel = screen.current;
    if (!modal || !panel) return;
    let native = false;
    function sync() {
      if (document.fullscreenElement === panel) native = true;
      else if (native) {
        native = false;
        modal?.close();
      }
    }
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      modal.close();
    };
  }, []);
  function expand() {
    dialog.current?.showModal();
    setOpen(true);
    // The full-window dialog remains available when the browser disallows fullscreen.
    screen.current?.requestFullscreen?.().then(() => {
      if (!dialog.current?.open && document.fullscreenElement === screen.current) void document.exitFullscreen();
    }).catch(() => {});
  }
  function close() {
    if (document.fullscreenElement === screen.current) void document.exitFullscreen();
    dialog.current?.close();
  }
  const occupied = tables.filter(Boolean).length;
  return <>
    <button className="table-expand" type="button" onClick={expand} aria-haspopup="dialog">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>
      </svg>Schermo intero
    </button>
    {typeof document !== "undefined" && createPortal(
      <dialog className="live-screen-dialog" ref={dialog} aria-label="Tavoli live" onClose={() => setOpen(false)}>
        <div ref={screen} className="live-screen">
          {open && <>
            <header>
              <h2>Tavoli live</h2>
              <span>{occupied} di {tables.length} occupati</span>
              <button type="button" onClick={close}>Esci <span aria-hidden="true">×</span></button>
            </header>
            <div className="screen-tables" data-count={tables.length}>
              {tables.map((match, index) => {
                const color = colors.get(competition.tableColors?.[index + 1] ?? "");
                return <article key={index} data-active={!!match} data-notified={current?.tableNumber === index + 1}
                  style={{borderTopColor: color ?? "#59cdc7"}}>
                  <header>
                    <TableBadge number={index + 1} settings={competition}/>
                    {match && <b>Live</b>}
                  </header>
                  {match ? <div>
                    <strong>{match.homeTeamName}</strong>
                    {match.awayTeamId && <><small>contro</small><strong>{match.awayTeamName}</strong></>}
                  </div> : <div>{competition.tournamentStartedAt ? "Libero" : "In attesa"}</div>}
                </article>;
              })}
            </div>
            <footer aria-live="polite" aria-atomic="true" data-alert={!!current}>
              {current ? <>
                <b>Nuova partita{alerts.length > 1 && ` · ${position % alerts.length + 1}/${alerts.length}`}</b>
                <TableBadge number={current.tableNumber} settings={competition} />
                <strong>{current.homeTeamName}{current.awayTeamName && " contro " + current.awayTeamName}</strong>
                <button type="button" aria-label="Chiudi avviso" onClick={() => dismiss(current.id)}>×</button>
              </> : <span>Nessuna nuova assegnazione</span>}
            </footer>
          </>}
        </div>
      </dialog>, document.body)}
  </>;
}

export function LiveTables({ competition, matches }: { competition: TournamentSettings; matches: Match[] }) {
  if (competition.competitionStage === "completed" || !matches.length) return null;
  const byId = new Map(matches.filter(m => m.status === "scheduled").map(m => [m.id, m]));
  const tables = Array.from({ length: competition.tableCount }, (_, index) =>
    competition.tournamentStartedAt ? byId.get(competition.activeMatchIdsByTable[index + 1]) : undefined);
  return <section className="live-tables" aria-label="Situazione tavoli" aria-live="polite">
    <header><strong>Tavoli</strong><span>{tables.filter(Boolean).length} di {tables.length} occupati</span>
      {competition.competitionStage === "groups" && <TableScreen key={competition.id} competition={competition} tables={tables} />}
    </header>
    <div className="table-grid">
      {tables.map((match, index) => <div key={index} className="table-slot" data-live={Boolean(match)}>
        <header><TableBadge number={index + 1} settings={competition} />
          {match ? <span className="fixture-state" data-state="live">Live</span> : <span>{competition.tournamentStartedAt ? "Libero" : "In attesa"}</span>}
        </header>
        {match && <strong>{match.homeTeamName}{match.awayTeamId && " vs " + match.awayTeamName}</strong>}
      </div>)}
    </div>
  </section>;
}
