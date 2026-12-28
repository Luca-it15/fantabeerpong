import { shootoutRanking, type Attempts } from "../domain/tournament/shootout";
import { TableBadge } from "../features/matches/LiveTables";
import { Fragment, useLayoutEffect, useEffect, useRef, useState, type CSSProperties } from "react";
import { resolveSeriesWinner } from "../domain/tournament/series";
import type { Match } from "../types/domain";
import { FixtureCard, FixtureSchedule, type FixtureControls } from "../features/matches/FixtureSchedule";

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

export function bracketPositions(groups: Record<string, { teamId: string }[]>, shootout?: {
  teams: { id: string }[];
  attempts: Attempts;
}) {
  const positions = new Map<string, number>();
  if (shootout) {
    for (const { team, rank, total } of shootoutRanking(shootout.teams, shootout.attempts)) {
      if (total !== null) positions.set(team.id, rank);
    }
  } else {
    for (const rows of Object.values(groups)) {
      rows.forEach(({ teamId }, index) => positions.set(teamId, index + 1));
    }
  }
  return positions;
}

interface KnockoutBracketProps extends FixtureControls {
  overview?: boolean;
  positions?: ReadonlyMap<string, number>;
  matches: Match[];
}

function getSeriesWinner(series: Match[]): string | null {
  const first = series[0];
  return first?.status === "bye" ? first.homeTeamId || first.awayTeamId : resolveSeriesWinner(series);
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

function SeriesDialog({ series, close, ...props }: KnockoutBracketProps & {
  series: BracketSeries;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="cup-dialog" aria-labelledby="cup-dialog-title" onCancel={close}>
      <header>
        <h3 id="cup-dialog-title">{series.label} · Partita {series.pairOrder}</h3>
        <button type="button" aria-label="Chiudi dettagli" onClick={close}>×</button>
      </header>
      {series.matches.map(match => (
        <FixtureCard {...props} key={match.id} match={match}
          leg={series.matches.length > 1 ? match.leg === 1 ? "Andata" : "Ritorno" : undefined} />
      ))}
    </dialog>
  );
}

function CupTree({ rounds, ...props }: KnockoutBracketProps & { rounds: BracketRound[] }) {
  const board = useRef<HTMLElement>(null);
  const fallback = useRef<HTMLDialogElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const pending = useRef<number | null>(null);
  useEffect(() => {
    const clearPending = () => {
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = null;
    };
    const sync = () => {
      clearPending();
      const active = document.fullscreenElement === board.current;
      setFullscreen(active);
      if (active) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      clearPending();
      document.removeEventListener("fullscreenchange", sync);
    };
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const dialog = fallback.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [expanded]);

  async function toggleFullscreen() {
    if (expanded) {
      setExpanded(false);
    } else if (document.fullscreenElement === board.current) {
      await document.exitFullscreen();
    } else {
      if (pending.current !== null) return;
      // Some browsers leave the fullscreen request pending instead of rejecting it.
      const showFallback = () => {
        if (pending.current !== timer) return;
        window.clearTimeout(timer);
        pending.current = null;
        if (document.fullscreenElement !== board.current) setExpanded(true);
      };
      const timer = window.setTimeout(showFallback, 1000);
      pending.current = timer;
      try {
        await board.current!.requestFullscreen();
      } catch {
        showFallback();
      }
    }
  }

  const [teamId, setTeamId] = useState("");
  const [selected, setSelected] = useState("");
  const teams = new Map<string, string>();
  for (const match of props.matches) {
    if (match.homeTeamId) teams.set(match.homeTeamId, match.homeTeamName);
    if (match.awayTeamId) teams.set(match.awayTeamId, match.awayTeamName);
  }
  const picked = rounds.flatMap(round => round.series).find(series => series.key === selected);
  const finalRound = rounds[rounds.length - 1];
  const sides = rounds.slice(0, -1);
  // Series are sorted by pairOrder, so each half feeds one finalist.
  const columns = [
    ...sides.map(round => ({ ...round, side: "left", series: round.series.slice(0, Math.ceil(round.series.length / 2)) })),
    { ...finalRound, side: "center" },
    ...sides.reverse().map(round => ({ ...round, side: "right", series: round.series.slice(Math.ceil(round.series.length / 2)) }))
  ];
  const slots = columns[0].series.length;
  const height = Math.max(240, slots * 98);
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = scroll.current!;
    const centerView = () => {
      const tracked = teamId && area.querySelector<HTMLElement>(".cup-game.tracked");
      const focus = tracked || area.querySelector<HTMLElement>(".cup-final .cup-game");
      if (!focus) return;
      const bounds = area.getBoundingClientRect();
      const game = focus.getBoundingClientRect();
      area.scrollLeft += game.left + game.width / 2 - bounds.left - bounds.width / 2;
      area.scrollTop += game.top + game.height / 2 - bounds.top - bounds.height / 2;
    };
    centerView();
    const observer = new ResizeObserver(centerView);
    observer.observe(area);
    return () => observer.disconnect();
  }, [expanded, fullscreen, teamId, columns.length, slots]);

  const center = (index: number, count: number) => (index + 0.5) * 100 / count;

  const content = (
    <>
      <div className="cup-toolbar">
        <h3>Fase finale</h3>
        <label>Segui una squadra
          <select value={teamId} onChange={event => setTeamId(event.target.value)}>
            <option value="">Tutte le squadre</option>
            {[...teams].sort((a, b) => a[1].localeCompare(b[1], "it")).map(([id, name]) =>
              <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="cup-expand" onClick={toggleFullscreen}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d={fullscreen || expanded ? "M2 7h5V2m6 0v5h5m0 6h-5v5m-6 0v-5H2" : "M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5"} />
          </svg>
          {fullscreen || expanded ? "Esci da schermo intero" : "Schermo intero"}
        </button>
      </div>
      <p>{props.positions?.size ? "Il numero a sinistra indica la posizione in classifica prima del tabellone. " : ""}Seleziona una partita per i dettagli. <span>Scorri a sinistra e a destra per esplorare i due lati del tabellone.</span></p>
      <div ref={scroll} className="cup-scroll" tabIndex={0} role="region" aria-label="Incontri della fase finale">
        <div className={slots >= 8 ? "cup-grid cup-dense" : "cup-grid"} style={{ "--rounds": columns.length } as CSSProperties}>
          {columns.map((round, column) => {
            const final = round.side === "center";
            const next = final ? undefined : columns[column + (round.side === "right" ? -1 : 1)];
            return (
              <div className={final ? "cup-round cup-final" : "cup-round"} data-side={round.side} key={round.side + round.roundOrder}>
                <h4>{round.label}</h4>
                <div className="cup-track" style={{ "--track-height": height + "px", "--slots": slots } as CSSProperties}>
                  {final && (
                    <svg className="cup-trophy" aria-hidden="true" viewBox="0 0 64 64">
                      <path d="M17 13H5Q5 34 24 34M47 13H59Q59 34 40 34M32 38V53M21 55H43"
                        stroke="#b37a19" strokeWidth="5" strokeLinecap="round" fill="none" />
                      <path d="M14 6H50Q50 42 32 42T14 6" fill="#ffca59" />
                      <path d="M32 13l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" fill="#fff8d8" />
                    </svg>
                  )}
                  {round.series.map((series, index) => {
                    const first = series.matches[0];
                    const winner = getSeriesWinner(series.matches);
                    const live = series.matches.find(match => match.status === "scheduled" && props.liveMatchIds.has(match.id));
                    const active = Boolean(teamId && (first.homeTeamId === teamId || first.awayTeamId === teamId));
                    const target = next?.series.findIndex(candidate =>
                      candidate.matches.some(match => match.id === first.nextMatchId)) ?? -1;
                    const y = center(index, round.series.length);
                    const end = next && target >= 0 ? center(target, next.series.length) : y;
                    return (
                      <Fragment key={series.key}>
                        {target >= 0 && (
                          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
                            className={winner && winner === teamId ? "cup-link tracked" : "cup-link"}>
                            <path d={`M0 ${y} H50 V${end} H100`} vectorEffect="non-scaling-stroke" />
                          </svg>
                        )}
                        <button type="button" style={{ top: y + "%" }}
                          className={`cup-game${active ? " tracked" : ""}${live ? " live" : ""}`}
                          onClick={() => setSelected(series.key)} aria-haspopup="dialog">
                          <span className="cup-meta">
                            {first.status !== "bye" && <span>{final && winner ? "Campione" : "Partita " + series.pairOrder}</span>}
                            <span>{live ? <>Live {live.tableNumber && <TableBadge compact number={live.tableNumber} />}</>
                              : first.status === "bye" ? "Passaggio diretto" : winner ? "Conclusa"
                              : "Da giocare"}</span>
                          </span>
                          {(["home", "away"] as const).map(slot => {
                            const id = first[`${slot}TeamId`];
                            if (!id && first.status === "bye") return null;
                            const name = first[`${slot}TeamName`] || "Da definire";
                            const position = id && props.positions?.get(id);
                            const won = Boolean(id && winner === id);
                            return (
                              <span className={`cup-team${won ? " won" : ""}${!id ? " unknown" : ""}`} key={slot}>
                                {position && <span className="cup-position" title={position + "ª in classifica"}>{position}ª</span>}
                                <span className="cup-name" title={name}>{name}</span>
                                {won && <span aria-label="Vincente">✓</span>}
                                {series.matches.map(match => (
                                  <b key={match.id}>{match.status === "completed" && id
                                    ? (match.homeTeamId === id ? match.homeScore : match.awayScore) ?? (match.winnerTeamId === id ? "V" : "P") : "–"}</b>
                                ))}
                              </span>
                            );
                          })}
                        </button>
                      </Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {picked && <SeriesDialog {...props} series={picked} close={() => setSelected("")} />}
    </>
  );

  return (
    <section ref={board} className="cup-tree" aria-label="Tabellone a eliminazione diretta">
      {expanded ? (
        <dialog ref={fallback} className="cup-expanded" aria-label="Tabellone a schermo intero"
          onCancel={() => setExpanded(false)}>{content}</dialog>
      ) : content}
    </section>
  );
}

export function KnockoutBracket(props: KnockoutBracketProps) {
  const rounds = buildRounds(props.matches);

  if (rounds.length === 0) {
    return null;
  }

  if (props.overview) return <CupTree {...props} rounds={rounds} />;

  const groups = Object.fromEntries(rounds.map(round => [
    round.label, round.series.flatMap(series => series.matches)
  ]));
  const twoLegs = rounds.some(round => round.series.some(series => series.matches.length > 1));
  return (
    <FixtureSchedule groups={groups} liveMatchIds={props.liveMatchIds}
      renderMatch={match => (
        <FixtureCard {...props} match={match} key={match.id}
          leg={twoLegs && match.status !== "bye" ? match.leg === 1 ? "Andata" : "Ritorno" : undefined} />
      )} />
  );
}
