import { TableBadge } from "./LiveTables";
import { Fragment, useState, type ReactNode } from "react";
import type { GroupStanding, Match } from "../../types/domain";

type LeagueCalendarProps = {
  standings: GroupStanding[];
  blocks: { title: string; games: Match[] }[];
  liveMatchIds: ReadonlySet<string>;
  term: string;
  renderMatch: (match: Match) => ReactNode;
};

export function LeagueCalendar({ standings, blocks, liveMatchIds, term, renderMatch }: LeagueCalendarProps) {
  const [detail, setDetail] = useState<{teamId: string; matchId: string} | null>(null);
  return (
    <div className="league-calendar">
      <p>Squadre in ordine di classifica. Seleziona un incontro per vedere i dettagli.</p>
      <div className="league-scroll">
        <table>
          <caption className="sr-only">Calendario per squadra. Il primo punteggio è della squadra sulla riga.</caption>
          <thead>
            <tr>
              <th scope="col">Squadra</th>
              <th scope="col">Vinte</th>
              {blocks.map(block => <th scope="col" key={block.title}>{block.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {standings.map(({teamId, teamName, wins}, index) => {
              if (term && !teamName.toLocaleLowerCase("it").includes(term)) return null;
              const rounds = blocks.map(block => block.games.filter(match =>
                match.homeTeamId === teamId || match.awayTeamId === teamId));
              if (!rounds.some(round => round.length)) return null;
              const selected = detail?.teamId === teamId
                ? rounds.flat().find(match => match.id === detail.matchId) : undefined;
              return (
                <Fragment key={teamId}>
                  <tr>
                    <th scope="row"><div><span>{index + 1}</span>{teamName}</div></th>
                    <td>{wins}</td>
                    {rounds.map((games, i) => (
                      <td key={blocks[i].title}>
                        {!games.length && "–"}
                        {games.map(match => {
                          const home = match.homeTeamId === teamId;
                          const opponent = home ? match.awayTeamName : match.homeTeamName;
                          const done = match.status === "completed";
                          const live = !done && liveMatchIds.has(match.id);
                          const win = match.winnerTeamId === teamId;
                          const score = home ? [match.homeScore, match.awayScore] : [match.awayScore, match.homeScore];
                          const expanded = selected?.id === match.id;
                          return (
                            <button type="button" key={match.id} aria-expanded={expanded}
                              data-result={done ? win ? "win" : "loss" : live ? "live" : "next"}
                              onClick={() => setDetail(expanded ? null : {teamId, matchId: match.id})}>
                              <strong>{opponent}</strong>
                              <span>
                                {done ? <>{score.every(value => value != null) && <b>{score.join(" \u2013 ")}</b>}{win ? "Vinta" : "Persa"}</>
                                  : live ? <>Live {match.tableNumber && <TableBadge compact number={match.tableNumber} />}</> : "Da giocare"}
                              </span>
                            </button>
                          );
                        })}
                      </td>
                    ))}
                  </tr>
                  {selected && (
                    <tr className="league-detail">
                      <td colSpan={blocks.length + 2}>
                        {renderMatch(selected)}
                        <button type="button" className="btn-ghost" onClick={() => setDetail(null)}>Chiudi dettagli</button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
