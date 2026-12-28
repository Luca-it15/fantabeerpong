import { useState } from "react";
import { InstallApp } from "./InstallApp";
import { PlayerAvatar } from "../common/PlayerAvatar";
import type { ParticipationType } from "../../types/auth";

export type AppTab =
  | "tournament"
  | "tournament-rules"
  | "registrations"
  | "my-matches"
  | "hall-of-fame"
  | "fantasy"
  | "fantasy-ranking"
  | "fantasy-points"
  | "team"
  | "profile"
  | "settings"
  | "help"
  | "admin-links"
  | "admin";

export type TournamentTab = "overview" | "calendar" | "rankings";

interface AppSidebarProps {
  activeTab: AppTab;
  displayName: string;
  email: string;
  imageUrl: string | null;
  isAdmin: boolean;
  isOpen: boolean;
  showMyMatches?: boolean;
  teamRequestCount: number;
  participationType: ParticipationType | null;
  roleLabel: string;
  tournamentTab: TournamentTab;
  onClose: () => void;
  onLogout: () => void;
  onNavigate: (tab: AppTab, tournamentTab?: TournamentTab) => void;
}

export function AppSidebar({
  activeTab,
  displayName,
  email,
  imageUrl,
  isAdmin,
  isOpen,
  showMyMatches = false,
  teamRequestCount,
  participationType,
  roleLabel,
  tournamentTab,
  onClose,
  onLogout,
  onNavigate
}: AppSidebarProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const groups: Array<{
    title: string;
    icon: string;
    links: Array<{ label: string; tab: AppTab; sub?: TournamentTab }>;
  }> = [
    {
      title: "Torneo",
      icon: "M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v6m-5 1h10",
      links: [
        { label: "Panoramica", tab: "tournament", sub: "overview" },
        { label: "Regolamento", tab: "tournament-rules" },
        { label: "Squadre iscritte", tab: "registrations" },
        { label: "Calendario", tab: "tournament", sub: "calendar" },
        { label: "Le tue partite", tab: "my-matches" },
        { label: "Classifiche", tab: "tournament", sub: "rankings" },
        { label: "Hall of Fame", tab: "hall-of-fame" }
      ]
    },
    {
      title: "Fanta",
      icon: "m12 3 2.9 5.9 6.5 1-4.7 4.5 1.1 6.5L12 18l-5.8 2.9 1.1-6.5-4.7-4.5 6.5-1Z",
      links: [
        { label: "Squadra Fanta", tab: "fantasy" },
        { label: "Classifica Fanta", tab: "fantasy-ranking" },
        { label: "Punteggi Fanta", tab: "fantasy-points" }
      ]
    },
    {
      title: "Account e guida",
      icon: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
      links: [
        { label: "Profilo", tab: "profile" },
        { label: "Impostazioni", tab: "settings" },
        { label: "Guida", tab: "help" }
      ]
    }
  ];
  if (isAdmin) groups.push({
    title: "Gestione",
    icon: "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    links: [
      { label: "Pannello admin", tab: "admin" },
      { label: "Richieste di collegamento", tab: "admin-links" }
    ]
  });

  function badge(count: number, label: string) {
    return count > 0 && <span className="nav-badge" aria-label={count + " " + label}>{count}</span>;
  }

  return (
    <aside id="app-menu" className={`custom-sidebar ${isOpen ? "open" : ""}`}>
      <div className="brand-area app-sidebar-brand">
        <div className="app-sidebar-brand-main">
          <div className="brand-icon">
            <img className="brand-logo" src="/logo.png" alt="Caffè de la Paix Fanta Beer Pong" />
          </div>
          <div className="brand-text">
            <h2>Caffè de la Paix</h2>
            <span>Fanta Beer Pong</span>
          </div>
        </div>
        <button className="mobile-close-btn app-icon-button" onClick={onClose} aria-label="Chiudi menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <nav className="nav-menu" aria-label="Navigazione principale">
        {participationType === "player" && (
          <button className="nav-item nav-section" aria-current={activeTab === "team" ? "page" : undefined}
            onClick={() => { setExpanded(null); onNavigate("team"); }}>
            <MenuIcon path="M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a7 6 0 0 1 14 0m0-16a4 4 0 0 1 0 8m1 3q3 1 3 5" />
            La mia squadra
            {badge(teamRequestCount, "richieste di ingresso")}
          </button>
        )}
        {groups.map(({ title, icon, links }) => {
          const id = "menu-" + links[0].tab;
          const open = expanded === id;
          const current = links.find(({ tab, sub }) => tab === activeTab && (!sub || sub === tournamentTab));
          return (
            <div key={id} className="nav-group">
              <button className={current ? "nav-item nav-section active" : "nav-item nav-section"}
                aria-controls={id} aria-expanded={open} onClick={() => setExpanded(open ? null : id)}>
                <MenuIcon path={icon} />
                <span>{title}{current && !open && <small>{current.label}</small>}</span>
                <MenuIcon path="m6 9 6 6 6-6" />
              </button>
              <div id={id} className="nav-children" hidden={!open}>
                {links.map((link) => link.tab === "my-matches" && !showMyMatches ? null : (
                  <button key={link.tab + (link.sub ?? "")} aria-current={link === current ? "page" : undefined}
                    onClick={() => onNavigate(link.tab, link.sub)}>
                    {link.label}
                    {link.tab === "hall-of-fame" && <span aria-hidden="true">🏆</span>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <InstallApp />
        <div className="nav-item app-user-summary">
          <PlayerAvatar label={displayName || email || "U"} imageUrl={imageUrl} />
          <div className="app-user-copy">
            <strong>{displayName || email}</strong>
            <span>{roleLabel}</span>
          </div>
          <button className="btn-ghost app-logout-button" onClick={onLogout} title="Esci" aria-label="Esci">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );
}

function MenuIcon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}
