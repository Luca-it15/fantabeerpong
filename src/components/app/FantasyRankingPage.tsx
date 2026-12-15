import type { FantasyRankingRow } from "../../types/domain";

type FantasyRankingPageProps = {
  fantasyRanking: FantasyRankingRow[];
  loading: boolean;
  userId?: string;
};

export function FantasyRankingPage({ fantasyRanking, loading, userId }: FantasyRankingPageProps) {
  return (
    <section className="glass-card fantasy-ranking-card" aria-labelledby="fantasy-ranking-title">
      <div className="glass-card-header fantasy-ranking-header">
        <div>
          <p className="fantasy-ranking-eyebrow">Fanta</p>
          <h2 id="fantasy-ranking-title">Classifica Fanta</h2>
          <p>Posizioni, scelte e capitani di tutte le squadre fanta.</p>
        </div>
      </div>

      {loading ? (
        <div className="fantasy-ranking-empty" role="status">
          <p>Caricamento classifica Fanta…</p>
        </div>
      ) : fantasyRanking.length === 0 ? (
        <div className="fantasy-ranking-empty" role="status">
          <p>Nessuna squadra fanta registrata.</p>
        </div>
      ) : (
        <div className="fantasy-ranking-table-wrap">
          <table className="fantasy-ranking-table">
            <caption className="sr-only">Classifica delle squadre Fanta Beer Pong</caption>
            <thead>
              <tr>
                <th scope="col">Posizione</th>
                <th scope="col">Squadra fanta</th>
                <th scope="col">Scelte</th>
                <th scope="col">Punti</th>
              </tr>
            </thead>
            <tbody className="fantasy-ranking-list">
              {fantasyRanking.map((row, index) => {
                const isCurrentUser = row.ownerId === userId;
                const captainTeam = row.captainTeamId
                  ? row.picks.find((team) => team.id === row.captainTeamId)
                  : null;
                const captainLabel = row.captainTeamId === null
                  ? "Capitano non assegnato"
                  : captainTeam?.name ?? "Capitano non disponibile";

                return (
                  <tr
                    className={`fantasy-ranking-row ${isCurrentUser ? "is-current-user" : ""}`}
                    key={row.ownerId}
                  >
                    <td data-label="Posizione">
                      <span className="fantasy-ranking-position" aria-label={`Posizione ${index + 1}`}>
                        {index + 1}
                      </span>
                    </td>
                    <th data-label="Squadra fanta" scope="row">
                      <span className="fantasy-ranking-identity">
                        <span className="fantasy-ranking-name">{row.displayName}</span>
                        {isCurrentUser ? <span className="fantasy-ranking-current-badge">Tu</span> : null}
                      </span>
                    </th>
                    <td data-label="Scelte">
                      <div className="fantasy-ranking-picks-cell">
                        <ul className="fantasy-ranking-picks" aria-label={`Scelte di ${row.displayName}`}>
                          {row.picks.map((team) => {
                            const isCaptain = team.id === captainTeam?.id;

                            return (
                              <li className={isCaptain ? "is-captain" : ""} key={team.id}>
                                <span>{team.name}</span>
                                {isCaptain ? <span className="fantasy-ranking-captain">Capitano</span> : null}
                              </li>
                            );
                          })}
                        </ul>
                        <p className="fantasy-ranking-captain-summary">
                          <strong>Capitano:</strong> {captainLabel}
                        </p>
                      </div>
                    </td>
                    <td data-label="Punti">
                      <strong className="fantasy-ranking-points">{row.points} pt</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
