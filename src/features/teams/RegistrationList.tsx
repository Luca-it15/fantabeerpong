import { useMemo, useState, type ReactNode } from "react";
import { isRegistration } from "../../domain/teams/teamRules";
import { TeamProfile } from "./TeamProfile";
import type { HistorySource } from "../../domain/teams/teamHistory";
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
  sources: HistorySource[];
  actions?: (team: Team) => ReactNode;
};

export function RegistrationList({ teams, competitionId, admin, inviteId, actions, sources }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const rows = useMemo(() => teams
    .filter((team) => team.competitionId === competitionId)
    .map((team) => {
      const members = roster(team);
      const active = isRegistration(team, competitionId);
      const searchText = [team.name, members].join(" ").toLocaleLowerCase("it");
      return { team, members, active, searchText };
    }), [teams, competitionId]);
  const active = rows.filter((row) => row.active);
  const selected = active.find(row => row.team.id === selectedId);
  const confirmed = active.filter(({ team }) => team.registrationStatus === "confirmed").length;
  const invited = active.find(({ team }) => team.id === inviteId);
  const needle = search.trim().toLocaleLowerCase("it");
  const visible = (admin ? rows : active).filter((row) => {
    if (filter !== "all" && (!row.active || (row.team.registrationStatus ?? "pending") !== filter)) return false;
    return row.searchText.includes(needle);
  });
  const inviteIndex = invited ? visible.indexOf(invited) : -1;
  if (inviteIndex > 0) visible.unshift(...visible.splice(inviteIndex, 1));

  return (
    <section className="glass-card registration-list">
      <div className="glass-card-header">
        <h2>{admin ? "Iscrizioni" : "Squadre dell’edizione"}</h2>
        <p>{active.length} totali · {confirmed} {confirmed === 1 ? "confermata" : "confermate"} · {active.length - confirmed} in attesa</p>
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
        {visible.map(({ team, members, active: isActive }) => (
          <div className={`competition-list-row ${team === invited?.team ? "active" : ""}`} key={team.id}>
            <div className="pick-info">
              {team === invited?.team && <p className="eyebrow">Il tuo invito</p>}
              {isActive ? (
                <button type="button" className="team-profile-link" aria-haspopup="dialog"
                  onClick={() => setSelectedId(team.id)}>
                  <span>{team.name}</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              ) : <strong>{team.name}</strong>}
              <p>{members}</p>
              {isActive ? (
                <div className="registration-meta">
                  <RegistrationBadge team={team} />
                  <small>{team.memberIds?.length ?? 0}/2 · {team.status === "complete" ? "Completa" : "Un posto libero"}</small>
                </div>
              ) : <small>{team.status === "excluded" ? "Esclusa" : "Archiviata"}</small>}
            </div>
            {actions?.(team)}
          </div>
        ))}
        {!visible.length && <p className="empty-copy">Nessuna squadra trovata.</p>}
      </div>
      {selected && (
        <TeamProfile key={selected.team.id} competitionId={competitionId} team={selected.team}
          members={selected.members} sources={sources} onClose={() => setSelectedId(null)} />
      )}
    </section>
  );
}
