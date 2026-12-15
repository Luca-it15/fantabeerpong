import { PlayerAvatar } from "../common/PlayerAvatar";
import type { ParticipationType } from "../../types/auth";

export type AppTab =
  | "tournament"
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
  myMatchesApprovalCount?: number;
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
  myMatchesApprovalCount = 0,
  participationType,
  roleLabel,
  tournamentTab,
  onClose,
  onLogout,
  onNavigate
}: AppSidebarProps) {
  const navClass = (tab: AppTab, subTab?: TournamentTab) => {
    const selected = activeTab === tab && (!subTab || tournamentTab === subTab);
    return `nav-item ${selected ? "active" : ""}`;
  };

  return (
    <aside className={`custom-sidebar ${isOpen ? "open" : ""}`}>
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
        <button className={navClass("tournament", "overview")} onClick={() => onNavigate("tournament", "overview")}>
          Overview Torneo
        </button>
        <button className={navClass("tournament", "calendar")} onClick={() => onNavigate("tournament", "calendar")}>
          Calendario
        </button>
        {showMyMatches ? (
          <button className={navClass("my-matches")} onClick={() => onNavigate("my-matches")}>
            Le tue partite
            {myMatchesApprovalCount > 0 ? (
              <span className="nav-badge" aria-label={`${myMatchesApprovalCount} risultati da approvare`}>
                {myMatchesApprovalCount}
              </span>
            ) : null}
          </button>
        ) : null}
        <button className={navClass("tournament", "rankings")} onClick={() => onNavigate("tournament", "rankings")}>
          Classifiche
        </button>
        <button className={navClass("hall-of-fame")} onClick={() => onNavigate("hall-of-fame")}>
          Hall of Fame
        </button>
        <button className={navClass("fantasy")} onClick={() => onNavigate("fantasy")}>
          Squadra Fanta
        </button>
        <button className={navClass("fantasy-ranking")} onClick={() => onNavigate("fantasy-ranking")}>
          Classifica Fanta
        </button>
        <button className={navClass("fantasy-points")} onClick={() => onNavigate("fantasy-points")}>
          Punteggi Fanta
        </button>
        {participationType === "player" ? (
          <button className={navClass("team")} onClick={() => onNavigate("team")}>
            La mia squadra
            {teamRequestCount > 0 && (
              <span className="nav-badge" aria-label={`${teamRequestCount} richieste di ingresso`}>{teamRequestCount}</span>
            )}
          </button>
        ) : null}
        <button className={navClass("profile")} onClick={() => onNavigate("profile")}>
          Profilo
        </button>
        <button className={navClass("settings")} onClick={() => onNavigate("settings")}>
          Impostazioni
        </button>
        <button className={navClass("help")} onClick={() => onNavigate("help")}>
          Help
        </button>
        {isAdmin ? (
          <>
            <button className={navClass("admin-links")} onClick={() => onNavigate("admin-links")}>
              Richieste giocatori
            </button>
            <button className={navClass("admin")} onClick={() => onNavigate("admin")}>
              Admin Panel
            </button>
          </>
        ) : null}
      </nav>

      <div className="sidebar-footer">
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
