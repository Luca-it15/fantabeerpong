import { TableBadge } from "./LiveTables";
import type { Match } from "../../types/domain";
import type { MyMatchRow } from "../../types/matchResults";

export function MatchHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="fixture-heading">
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      <svg viewBox="0 0 124 90" aria-hidden="true">
        <g transform="rotate(-12 62 45)">
          <rect x="7" y="15" width="110" height="62" rx="6" fill="#087878" stroke="#92f3e0" strokeWidth="2"/>
          <path d="M62 15v62M7 46h110" stroke="#92f3e0" opacity=".65" />
          {[0, 1].map(side => (
            <g key={side} transform={side ? "translate(124 0) scale(-1 1)" : undefined}>
              {[[18,34],[18,46],[18,58],[29,40],[29,52],[40,46]].map(([x,y]) =>
                <circle key={x + "-" + y} cx={x} cy={y} r="4.3" stroke="#d8fff8" strokeWidth="1.5" fill="#093e46" />)}
            </g>
          ))}
        </g>
        <path d="M26 50Q47 1 81 30" stroke="#fff" strokeWidth="2" fill="none" strokeDasharray="4 5"/>
        <circle cx="81" cy="30" r="7" fill="#ffd383" />
      </svg>
    </header>
  );
}

export function MatchBoard({ match, live, row, leg, positions }: { positions?: ReadonlyMap<string, number>; match: Match; live: boolean; row?: MyMatchRow; leg?: string }) {
  const done = match.status === "completed";
  const scores = done ? match : null;
  const result = done && row && match.winnerTeamId
    ? match.winnerTeamId === row.teamId ? "Vittoria" : "Sconfitta"
    : "Conclusa";
  const state = done ? (row && match.winnerTeamId && match.winnerTeamId !== row.teamId ? "loss" : "done")
    : live ? "live" : "next";
  const status = match.status === "bye" ? "Passaggio diretto" : done ? result
    : live ? "Live" : "Da giocare";
  const individual = match.stage === "shotout" && !match.awayTeamId;
  const sides = [
    { id: match.homeTeamId, name: match.homeTeamName, score: scores?.homeScore },
    { id: match.awayTeamId, name: match.awayTeamName, score: scores?.awayScore }
  ].slice(0, individual ? 1 : 2);

  return (
    <>
      <div className="fixture-meta">
        <span>{row && match.stageLabel + " · "}Partita {match.pairOrder}{leg && " · " + leg}</span>
        {(live || done) && match.tableNumber && <TableBadge number={match.tableNumber} />}
        <span className="fixture-state" data-state={state}>
          {status}
        </span>
      </div>
      <div className="fixture-sides">
        {sides.map(({ id, name, score }, index) => {
          const position = id && positions?.get(id);
          const winner = id && match.winnerTeamId === id;
          return (
            <div className={winner ? "fixture-side winner" : "fixture-side"} key={index}>
              {position ? (
                <span className="fixture-monogram" title={position + "ª in classifica"}>{position}ª</span>
              ) : (
                <span className="fixture-monogram" aria-hidden="true">{(name || "").trim().slice(0, 2).toLocaleUpperCase("it")}</span>
              )}
              <strong>{name || "Da definire"}{row && id === row.teamId && <small>La tua squadra</small>}</strong>
              {winner && <span className="fixture-win" aria-label="Vincente">✓</span>}
              {score != null && <b>{score}</b>}
            </div>
          );
        })}
      </div>
    </>
  );
}
