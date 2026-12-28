import { isRegistration } from "../../domain/teams/teamRules";
import { ShareButton } from "../teams/RegistrationShare";
import { useState } from "react";
import type { Team } from "../../types/domain";

export type AdminTab = "home" | "competitions" | "preview" | "progress" | "draw" | "players" | "teams" | "users";

type Props = {
  competitionId: string | null;
  teams: Team[];
  navigate: (tab: AdminTab) => void;
  openLinks: () => void;
};

function Icon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

export function AdminHome({ competitionId, teams, navigate, openLinks }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const registrations = teams.filter(team => isRegistration(team, competitionId));
  const confirmed = registrations.filter(team => team.registrationStatus === "confirmed").length;
  const waiting = registrations.length - confirmed;
  const groups = [
    {
      title: "Torneo",
      description: "Edizioni, calendario e sorteggio",
      icon: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 15h3m4 0h3",
      links: [
        { label: "Gestisci edizioni", open: () => navigate("competitions") },
        { label: "Anteprima e simulazione", open: () => navigate("preview") },
        { label: "Calendario e andamento", open: () => navigate("progress") },
        { label: "Sorteggio dei gironi", open: () => navigate("draw") }
      ]
    },
    {
      title: "Persone",
      description: "Giocatori, ruoli e collegamenti",
      icon: "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a7 6 0 0 1 14 0m0-16a4 4 0 0 1 0 8m1 3q3 1 3 5",
      links: [
        { label: "Anagrafica giocatori", open: () => navigate("players") },
        { label: "Ruoli e permessi", open: () => navigate("users") },
        { label: "Richieste di collegamento", open: openLinks }
      ]
    }
  ];
  return (
    <section className="glass-card admin-home">
      <h2>Pannello admin</h2>
      <button className="admin-choice" type="button" onClick={() => navigate("teams")}>
        <span className="admin-symbol"><Icon path="M8 5H5v16h14V5h-3M8 3h8v4H8zM8 13l3 3 5-6" /></span>
        <span><strong>Iscrizioni · {registrations.length}</strong>
          <small>{!competitionId ? "Nessuna edizione attiva" : registrations.length
            ? (confirmed === 1 ? "1 confermata" : confirmed + " confermate") + " · " + waiting + " in attesa"
            : "Nessuna squadra iscritta"}</small>
        </span>
        <Icon path="m9 6 6 6-6 6" />
      </button>
      {competitionId && <ShareButton competitionId={competitionId} />}
      {groups.map(group => {
        const open = expanded === group.title;
        const id = "admin-" + group.title;
        return (
          <div className="admin-group" key={id}>
            <button type="button" className="admin-choice" aria-expanded={open} aria-controls={id}
              onClick={() => setExpanded(open ? null : group.title)}>
              <span className="admin-symbol"><Icon path={group.icon} /></span>
              <span><strong>{group.title}</strong><small>{group.description}</small></span>
              <Icon path={open ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
            </button>
            <div className="admin-options" id={id} hidden={!open}>
              {group.links.map(link => (
                <button key={link.label} type="button" onClick={link.open}>
                  {link.label}<Icon path="m9 6 6 6-6 6" />
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
