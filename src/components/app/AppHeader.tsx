import { formatDateTime } from "../../utils/dateTime";

interface CompetitionHeaderDetails {
  competitionEndAt?: string | null;
  competitionStartAt?: string | null;
  fantasyLockAt?: string | null;
}

interface AppHeaderProps {
  competition: CompetitionHeaderDetails | null;
  competitionName: string;
  competitionSummaryLabel: string | null;
  lockClosed: boolean;
  menuOpen: boolean;
  onOpenMenu: () => void;
}

export function AppHeader({
  competition,
  competitionName,
  competitionSummaryLabel,
  lockClosed,
  menuOpen,
  onOpenMenu
}: AppHeaderProps) {
  return (
    <header className="top-header">
      <div className="app-header-main">
        <button className="mobile-menu-btn" onClick={onOpenMenu} aria-label="Apri menu" aria-expanded={menuOpen} aria-controls="app-menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="28" height="28">
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <div className="header-title-area">
          <h1>{competitionName}</h1>
          <p className="desktop-only-text">Seleziona una voce nel menu per visualizzare e gestire i dati del torneo.</p>
        </div>
      </div>
      <div className="progress-capsules">
        {competitionSummaryLabel && <span className="status-capsule highlight">{competitionSummaryLabel}</span>}
        {competition?.competitionStartAt && <span className="status-capsule">Inizio: {formatDateTime(competition.competitionStartAt)}</span>}
        {competition?.competitionEndAt && <span className="status-capsule">Fine: {formatDateTime(competition.competitionEndAt)}</span>}
        {competition?.fantasyLockAt && <span className="status-capsule">Capitano fino a: {formatDateTime(competition.fantasyLockAt)}</span>}
        <span className={`status-capsule ${lockClosed ? "danger" : "success"}`}>
          {lockClosed ? "Mercato chiuso" : "Mercato aperto"}
        </span>
      </div>
    </header>
  );
}
