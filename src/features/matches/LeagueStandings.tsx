import { Fragment, useState } from "react";
import type { GroupStanding, Match, Team } from "../../types/domain";
import { TableBadge } from "./LiveTables";
import "./leagueStandings.css";

type Row = Pick<GroupStanding, "teamId" | "teamName" | "matchesPlayed" | "wins" | "losses">
  & Partial<Pick<GroupStanding, "qualificationScore" | "drawNumber" | "points" | "tieBreakLabel">>;

type Props = {
  onDraw?: (teamId: string) => void;
  drawBusy?: boolean;
  attempts?: import("../../domain/tournament/shootout").Attempts;
  groups: Record<string, GroupStanding[]>;
  qualifiedCount: number;
  teams: (Team & { wins: number })[];
  matches: Match[];
  liveIds: ReadonlySet<string>;
  mine?: string;
  roster: (team: Team) => string;
};

function Rack() {
  return <svg viewBox="0 0 196 118" aria-hidden="true">
    <g transform="rotate(-13 110 64)">
      {[0,1,2,3].map(row => Array.from({length: row+1}, (_,i) =>
        <g key={i} transform={`translate(${112 + (i-row/2)*31} ${19 + row*26})`}>
          <circle r="14" cy="3" fill="#042f38"/>
          <circle r="13" stroke="#bafbf0" strokeWidth="2" fill="#10787b"/>
          <circle r="9" fill="#084f58"/>
          <path d="M-7 1Q-6 7 0 7" fill="none" stroke="#39c6b6" strokeWidth="2"/>
        </g>))}
    </g>
    <path d="M1 82Q24 -22 91 41" fill="none" stroke="#ffe0a2" strokeWidth="2" strokeDasharray="5 6"/>
    <circle cx="92" cy="42" r="11" fill="#ffc257"/>
    <circle cx="89" cy="38" r="3" fill="#fff3cd"/>
  </svg>;
}

export function LeagueStandings({onDraw, drawBusy, attempts, groups, qualifiedCount, teams, matches, liveIds, mine, roster}: Props) {
  function qualification(row: {teamId: string; qualificationScore?: number}) {
    const score = attempts?.[row.teamId];
    return score?.first != null && score.second != null ? score.first + score.second : row.qualificationScore;
  }
  const [total, setTotal] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string>();
  const playoffs = qualifiedCount === 24;
  const league = Object.keys(groups).length > 0;
  const byWins = !league || total;
  const games = matches.filter(m => m.stage !== "shotout" && m.status !== "bye"
    && (byWins || m.stage === "group") && m.homeTeamId && m.awayTeamId);
  const finished = games.filter(m => m.status === "completed").length;
  const complete = games.length > 0 && finished === games.length;
  const lookup = new Map(teams.map(team => [team.id,team]));
  const lists: [string, Row[]][] = byWins ? [["Torneo", teams.map(team => {
    const played = games.filter(m => m.status === "completed" && [m.homeTeamId,m.awayTeamId].includes(team.id)).length;
    return { teamId: team.id, teamName: team.name, wins: team.wins, losses: played - team.wins,
      matchesPlayed: played };
  })]] : Object.entries(groups);
  const term = query.trim().toLocaleLowerCase("it");
  const live = games.filter(m => m.status === "scheduled" && liveIds.has(m.id));

  const tied = Object.values(groups).flat().filter(row => row.drawRequired && (!attempts || !row.drawNumber));
  return <section className="glass-card league-rank" aria-label="Classifica torneo">
    {!byWins && tied.length > 0 && <section className="league-draw">
      <h3>Estrazioni a pari merito</h3>
      <p>Un numero per squadra da 1 a {Object.values(groups).flat().length}, senza ripetizioni. Passa davanti chi estrae il numero più basso.</p>
      {tied.map(row => <div key={row.teamId}>
        <strong>{row.teamName}</strong>
        {row.drawNumber ? <b>Estratto n. {row.drawNumber}</b> : onDraw ?
          <button type="button" className="btn-primary" aria-label={`Estrazione per ${row.teamName}`}
            disabled={drawBusy} onClick={() => onDraw(row.teamId)}>Estrazione</button> : <span>In attesa</span>}
      </div>)}
    </section>}
    <header className="lr-head">
      <div>
        <span>{byWins ? "Tutto il torneo" : "Girone unico"} · {teams.length} squadre</span>
        <h2>{byWins ? "Vittorie totali" : "Classifica campionato"}</h2>
        <div className="lr-progress">
          <span>{finished} su {games.length} partite concluse</span>
          {live.length > 0 && <b>● {live.length} Live</b>}
        </div>
        {games.length > 0 && <progress aria-label="Partite concluse" value={finished} max={games.length} />}
      </div>
      <Rack />
    </header>
    <div className="lr-tools">
      {league && <div role="group" aria-label="Classifica">
        {["Campionato", "Vittorie totali"].map((name,i) =>
          <button type="button" key={name} aria-pressed={total === Boolean(i)}
            onClick={() => {setTotal(Boolean(i)); setExpanded(undefined);}}>{name}</button>)}
      </div>}
      <label>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input type="search" aria-label="Cerca squadra" placeholder="Cerca squadra" value={query} onChange={e => setQuery(e.target.value)}/>
      </label>
    </div>
    {!byWins && <p className="lr-note">Le prime {qualifiedCount} accedono alla fase finale. A parità di punti contano le vittorie, poi il totale delle qualificazioni{attempts && ", la manche migliore"} e infine il numero estratto più basso.
      {playoffs && " 1ª–8ª agli ottavi · 9ª–24ª ai playoff · dalla 25ª eliminate."}</p>}
    {lists.map(([group,rows]) => {
      const visible = rows.map((row,i) => ({...row, place:i+1}))
        .filter(row => row.teamName.toLocaleLowerCase("it").includes(term));
      if (!visible.length) return null;
      return <div key={group} className="lr-list">
        {lists.length > 1 && <h3>{group}</h3>}
        <table>
          <caption className="sr-only">{byWins ? "Vittorie totali" : group}</caption>
          <thead><tr>
            <th aria-label="Posizione">#</th><th>Squadra</th>
            <th title="Giocate">G</th>
            {!byWins && <th title="Vinte">V</th>}
            <th title="Perse">P</th>
            {!byWins && <th className="lr-qual" title="Qualifiche">Qual.</th>}
            <th>{byWins ? "Vinte" : "Pt"}</th>
          </tr></thead>
          <tbody>{visible.map(row => {
            const id = row.teamId;
            const team = lookup.get(id);
            const open = expanded === id;
            const playing = live.find(m => m.homeTeamId === id || m.awayTeamId === id);
            const cutoff = !byWins && row.place <= qualifiedCount;
            const cols = byWins ? 5 : 7;
            return <Fragment key={id}>
              {!byWins && row.place === qualifiedCount + 1 && !term && <tr className="lr-cut"><td colSpan={cols}>Soglia qualificazione · {qualifiedCount} posti</td></tr>}
              <tr className="lr-row" data-zone={!byWins && playoffs ? row.place <= 8 ? "green" : cutoff ? "amber" : "red" : undefined} data-top={cutoff} data-mine={mine === id} data-open={open}>
                <td>{row.place}</td>
                <th scope="row">
                  <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? undefined : id)}>
                    <span className="draft-crest" aria-hidden="true">{team?.imageUrl
                      ? <img loading="lazy" src={team.imageUrl} alt=""/> : row.teamName.slice(0,2).toLocaleUpperCase("it")}</span>
                    <span>{row.teamName}{mine === id && <small>La tua squadra</small>}
                      {playing && <small>● Live {playing.tableNumber && <TableBadge compact number={playing.tableNumber}/>}</small>}
                      {!byWins && complete && row.tieBreakLabel && <small>{row.tieBreakLabel.replace("Shotout","Shoutout")}</small>}
                    </span>
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
                  </button>
                </th>
                <td>{row.matchesPlayed}</td>
                {!byWins && <td>{row.wins}</td>}
                <td>{row.losses}</td>
                {!byWins && <td className="lr-qual">{qualification(row)}</td>}
                <td><strong>{byWins ? row.wins : row.points}</strong></td>
              </tr>
              {open && <tr className="lr-more"><td colSpan={cols}>
                {team && <b>{roster(team)}</b>}
                {!byWins && <p>Qualifiche · {qualification(row)}
                  {attempts?.[id] && ` · Migliore ${Math.max(attempts[id].first ?? 0, attempts[id].second ?? 0)}`}
                  {row.drawNumber && ` · Estratto n. ${row.drawNumber}`}</p>}
                {games.filter(m => [m.homeTeamId,m.awayTeamId].includes(id))
                  .sort((a,b) => a.roundOrder-b.roundOrder).map(m => <div key={m.id}>
                    <span>{m.homeTeamId === id ? m.awayTeamName : m.homeTeamName}</span>
                    <strong>{m.status === "completed" ? m.winnerTeamId === id ? "Vinta" : "Persa"
                      : liveIds.has(m.id) ? <>Live {m.tableNumber && <TableBadge compact number={m.tableNumber}/>}</> : "Da giocare"}</strong>
                  </div>)}
              </td></tr>}
            </Fragment>;
          })}</tbody>
        </table>
      </div>;
    })}
    {!lists.some(([,rows]) => rows.some(row => row.teamName.toLocaleLowerCase("it").includes(term))) &&
      <p className="lr-note">{term ? "Nessuna squadra trovata." : "Classifica disponibile dopo la generazione del calendario."}</p>}
  </section>;
}
