import { useEffect, useRef, useState } from "react";
import type { Team } from "../../types/domain";
import type { HistorySource } from "../../domain/teams/teamHistory";
import { loadStats, loadTeamProfile } from "../../services/teamHistoryService";
import { HistoryTotals, RecordLine } from "./TeamHistory";

type Props = {
  competitionId: string;
  team: Team;
  members: string;
  sources: HistorySource[];
  archivedEdition?: string;
  backLabel?: string;
  onClose: () => void;
};

type Records = Awaited<ReturnType<typeof loadTeamProfile>>;

export function TeamProfile({ competitionId, team, members, sources, archivedEdition, backLabel = "Torna alle squadre", onClose }: Props) {
  const words = team.name.trim().split(/\s+/);
  const initials = (words.length > 1 ? Array.from(words[0])[0] + Array.from(words[1])[0] : Array.from(team.name).slice(0, 2).join("")).toUpperCase();
  const dialog = useRef<HTMLDialogElement>(null);
  const [records, setRecords] = useState<Records | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let active = true;
    setFailed(false);
    const request = archivedEdition
      ? loadStats({ editionId: competitionId, sourceId: team.id }).then(stats => [
          { source: { editionId: competitionId, edition: archivedEdition, team }, stats }
        ])
      : loadTeamProfile(competitionId, team.id, sources);
    request.then(rows => {
      if (active) setRecords(rows);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [competitionId, team, sources, archivedEdition, attempt]);

  return (
    <dialog className="team-profile" ref={dialog} aria-labelledby="team-profile-name" onCancel={onClose}>
      <button className="team-profile-back" type="button" onClick={onClose}>
        <span aria-hidden="true">←</span> {backLabel}
      </button>
      <div className="team-identity">
        {team.imageUrl ? <img className="team-logo" src={team.imageUrl} alt="" /> :
          <span className="team-logo" aria-hidden="true">{initials}</span>}
        <div>
          <h2 id="team-profile-name">{team.name}</h2>
          {members && <p>{members}</p>}
        </div>
      </div>
      <section className="team-history">
        <h3>{archivedEdition ? "Risultati della squadra" : "Statistiche delle edizioni passate"}</h3>
        {failed ? (
          <div role="alert">
            <p>Non è stato possibile caricare le statistiche.</p>
            <button type="button" className="btn-ghost" onClick={() => setAttempt(n => n + 1)}>Riprova</button>
          </div>
        ) : !records ? (
          <p role="status">Caricamento statistiche…</p>
        ) : !records.length ? (
          <p>Non ci sono ancora statistiche storiche per questa squadra.</p>
        ) : (
          <>
            <HistoryTotals records={records.map(row => row.stats)} />
            {records.map(({ source, stats }) => (
              <article key={source.editionId}>
                <strong>{source.edition}</strong>
                {source.team.name !== team.name && <p>In gara come {source.team.name}</p>}
                <RecordLine stats={stats} />
              </article>
            ))}
          </>
        )}
      </section>
    </dialog>
  );
}
