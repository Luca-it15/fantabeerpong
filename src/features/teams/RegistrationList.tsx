import { useState, type ReactNode } from "react";
import type { Team } from "../../types/domain";
import type { TeamRegistration } from "../../types/teams";

export function RegistrationBadge({ team }: { team: TeamRegistration }) {
  const confirmed = team.registrationStatus === "confirmed";
  return (
    <span className={`status-capsule ${confirmed ? "success" : "pending-fee"}`}>
      {confirmed ? "Confermata" : "In attesa di conferma"}
    </span>
  );
}

function roster(team: Team) {
  const members = team.status === "excluded" ? team.formerMemberSnapshots : team.memberSnapshots;
  return members?.map((member) => member.displayName).join(" e ")
    || team.playerSummaries.map((player) => player.label || player.fullName).join(" e ");
}

type Props = {
  teams: Team[];
  competitionId: string;
  admin?: boolean;
  inviteId?: string | null;
  actions: (team: Team) => ReactNode;
};

export function RegistrationList({ teams, competitionId, admin, inviteId, actions }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const edition = teams.filter((team) => team.competitionId === competitionId);
  const active = edition.filter((team) => team.status === "complete" || team.status === "recruiting");
  const confirmed = active.filter((team) => team.registrationStatus === "confirmed").length;
  const invited = active.find((team) => team.id === inviteId);
  const needle = search.trim().toLocaleLowerCase("it");
  const visible = (admin ? edition : active).filter((team) => {
    if (filter !== "all" && (!active.includes(team) || (team.registrationStatus ?? "pending") !== filter)) return false;
    return `${team.name} ${roster(team)}`.toLocaleLowerCase("it").includes(needle);
  });
  if (invited && visible.includes(invited)) {
    visible.splice(visible.indexOf(invited), 1);
    visible.unshift(invited);
  }

  return (
    <section className="glass-card registration-list">
      <div className="glass-card-header">
        <h2>{admin ? "Iscrizioni" : "Squadre dell’edizione"}</h2>
        <p>{confirmed} confermate · {active.length - confirmed} in attesa</p>
      </div>
      {inviteId && !invited && <p role="status">Invito non disponibile per questa edizione.</p>}
      <div className="registration-tools">
        <input aria-label="Cerca squadra o giocatore" placeholder="Cerca squadra o giocatore" type="search"
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <select aria-label="Stato iscrizione" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Tutte</option>
          <option value="confirmed">Confermate</option>
          <option value="pending">In attesa</option>
        </select>
      </div>
      <div className="competition-list top-gap">
        {visible.map((team) => (
          <div className={`competition-list-row ${team === invited ? "active" : ""}`} key={team.id}>
            <div className="pick-info">
              {team === invited && <p className="eyebrow">Il tuo invito</p>}
              <strong>{team.name}</strong>
              <p>{roster(team)}</p>
              {active.includes(team) ? (
                <div className="registration-meta">
                  <RegistrationBadge team={team} />
                  <small>{team.memberIds?.length ?? 0}/2 · {team.status === "complete" ? "Completa" : "Un posto libero"}</small>
                </div>
              ) : <small>{team.status === "excluded" ? "Esclusa" : "Archiviata"}</small>}
            </div>
            {actions(team)}
          </div>
        ))}
        {!visible.length && <p className="empty-copy">Nessuna squadra trovata.</p>}
      </div>
    </section>
  );
}
