import type { personalQualification } from "../../domain/matches/myMatches";
import type { MyMatchRow } from "../../types/matchResults";
import { MatchBoard, MatchHeading } from "./MatchBoard";

const sections = [
  ["live", "In corso"],
  ["scheduled", "Da giocare"],
  ["completed", "Concluse"]
] as const;

type Props = {
  rows: MyMatchRow[];
  qualification: ReturnType<typeof personalQualification>;
};

export function MyMatchesPage({ rows, qualification }: Props) {
  const completed = rows.filter(row => row.state === "completed");
  const wins = completed.filter(row => row.match.winnerTeamId === row.teamId).length;
  return (
    <div className="glass-card fixture-page">
      <MatchHeading title="Le tue partite" subtitle={rows.length
        ? `${completed.length} di ${rows.length} concluse · ${wins} ${wins === 1 ? "vittoria" : "vittorie"}`
        : "Il calendario della tua squadra sarà disponibile dopo le qualificazioni."} />
      {qualification && (
        <section className="personal-qualification">
          <h3>Qualificazioni</h3>
          <dl>
            {"first" in qualification && <>
              <div><dt>1ª manche</dt><dd>{qualification.first ?? "—"}</dd></div>
              <div><dt>2ª manche</dt><dd>{qualification.second ?? "—"}</dd></div>
            </>}
            <div><dt>{"first" in qualification ? "Totale" : "Punteggio"}</dt><dd>{qualification.total ?? "—"}</dd></div>
            {qualification.draw != null && <div><dt>Numero estratto</dt><dd>{qualification.draw}</dd></div>}
          </dl>
        </section>
      )}
      {sections.map(([state, title]) => {
        const games = rows.filter(row => row.state === state);
        return games.length > 0 && (
          <section key={state}>
            <h3>{title} ({games.length})</h3>
            <div className="fixture-grid personal-fixtures">
              {games.map(row => (
                <article className="fixture-card" key={row.match.id}>
                  <MatchBoard match={row.match} live={state === "live"} row={row} />
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
