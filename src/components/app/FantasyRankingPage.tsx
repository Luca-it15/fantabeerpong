import { useRef, useState } from "react";
import type { FantasyRankingRow } from "../../types/domain";

type FantasyRankingPageProps = {
  fantasyRanking: FantasyRankingRow[];
  loading: boolean;
  userId?: string;
};

function CupRack() {
  return (
    <svg className="standings-art" viewBox="0 0 174 104" aria-hidden="true">
      <path d="M1 73Q47 -23 99 32" fill="none" stroke="#79efda" strokeWidth="2" strokeDasharray="4 6" />
      {[58, 118, 88].map((x, index) => (
        <g key={x} transform={`translate(${x} ${index === 2 ? 49 : 29})`}>
          <path d="M2 5h48l-8 43q-16 7-32 0Z" fill={index === 2 ? "#79efda" : "#189c99"} stroke="#093e46" strokeWidth="2" />
          <ellipse cx="26" cy="5" rx="24" ry="5" fill="#075860" stroke="#ccfff6" strokeWidth="3" />
          <path d="M11 16l4 24" stroke="white" opacity=".55" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      <circle cx="103" cy="32" r="10" fill="#ffce76" />
      <circle cx="100" cy="28" r="3" fill="#fff3cd" />
    </svg>
  );
}

export function FantasyRankingPage({ fantasyRanking, loading, userId }: FantasyRankingPageProps) {
  const [query, setQuery] = useState("");
  const myRow = useRef<HTMLElement>(null);
  const position = fantasyRanking.findIndex(row => row.ownerId === userId);
  const term = query.trim().toLocaleLowerCase("it");
  const rows = fantasyRanking.map((row, index) => ({ row, rank: index + 1 }))
    .filter(({ row }) => [row.displayName, ...row.picks.map(team => team.name)]
      .some(name => name.toLocaleLowerCase("it").includes(term)));

  function showMyRow() {
    setQuery("");
    requestAnimationFrame(() => {
      myRow.current?.focus({ preventScroll: true });
      myRow.current?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <section className="glass-card standings" aria-labelledby="fantasy-ranking-title">
      <header className="standings-header">
        <h2 id="fantasy-ranking-title">Classifica Fanta</h2>
        {!loading && fantasyRanking.length > 0 && (
          <span>{fantasyRanking.length} {fantasyRanking.length === 1 ? "formazione" : "formazioni"}</span>
        )}
        <CupRack />
      </header>
      {loading || !fantasyRanking.length ? (
        <p role="status">{loading ? "Caricamento classifica Fanta…" : "Nessuna squadra fanta registrata."}</p>
      ) : (
        <>
          <div className="standings-tools">
            <input type="search" value={query} onChange={event => setQuery(event.target.value)}
              placeholder="Cerca nome o squadra" aria-label="Cerca nome o squadra" />
            {position >= 0 && (
              <button type="button" onClick={showMyRow}>
                Vai alla mia posizione <strong>{position + 1}ª</strong>
              </button>
            )}
          </div>
          {rows.length === 0 && <p role="status">Nessun risultato. Prova un altro nome.</p>}
          <ol className="standings-list">
            {rows.map(({row, rank}) => {
              const mine = row.ownerId === userId;
              const captain = row.picks.find(team => team.id === row.captainTeamId);
              return (
                <li key={row.ownerId} value={rank} className={mine ? "is-mine" : undefined}>
                  <details>
                    <summary ref={mine ? myRow : undefined}>
                      <span className="standings-place" data-place={row.points > 0 ? rank : undefined}>
                        <span className="sr-only">Posizione </span>{rank}
                      </span>
                      <span className="standings-owner">
                        <strong>{row.displayName}{mine && <span>Tu</span>}</strong>
                        <small>
                          {captain ? <><span aria-hidden="true">★ </span><span className="sr-only">Capitano </span>{captain.name}</>
                            : row.captainTeamId ? "Capitano non disponibile" : "Capitano non assegnato"}
                        </small>
                      </span>
                      <strong className="standings-score">{row.points} <small>pt</small></strong>
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
                        <path d="m4 7 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </summary>
                    {row.picks.length ? (
                      <ul aria-label={`Scelte di ${row.displayName}`}>
                        {row.picks.map(team => (
                          <li key={team.id}>
                            <span className="draft-crest" aria-hidden="true">
                              {team.imageUrl ? <img loading="lazy" src={team.imageUrl} alt="" /> : team.name.slice(0, 2).toLocaleUpperCase("it")}
                            </span>
                            <span className="standings-pick-name">
                              <strong>{team.name}</strong>
                              {team.id === captain?.id && <small>★ Capitano</small>}
                              {team.fantasyAdjustments?.map(item => (
                                <small key={item.label}>{item.points > 0 ? "+" : ""}{item.points} · {item.label}</small>
                              ))}
                            </span>
                            <strong className="standings-pick-score">{team.fantasyPoints} pt</strong>
                          </li>
                        ))}
                      </ul>
                    ) : <p>Formazione non disponibile.</p>}
                  </details>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
