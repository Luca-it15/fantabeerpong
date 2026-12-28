import { useState, type ReactNode } from "react";
import { InstallApp } from "../app/InstallApp";
import { FantasyScoringPage } from "../app/FantasyScoringPage";

type PublicLandingProps = {
  competitionName: string;
  winnerName?: string | null;
  authPanel: ReactNode;
};

export function PublicLanding({ competitionName, winnerName, authPanel }: PublicLandingProps) {
  const [tab, setTab] = useState<"auth" | "points">("auth");

  return (
    <div className="public-shell">
      <div className={`auth-wrapper fade-in ${tab === "points" ? "show-points" : ""}`}>
        <header className="landing-brand">
          <img src="/icon-192.png" alt="Caffè de la Paix" />
          <div>
            {competitionName !== "Fanta Beer Pong" && <p>Fanta Beer Pong</p>}
            <h1>{competitionName}</h1>
            {winnerName && <p className="winner">Vincitore: {winnerName}</p>}
          </div>
        </header>
        {tab === "auth" ? (
          <>
            {authPanel}
            <div className="landing-actions">
              <button className="btn-ghost" onClick={() => setTab("points")} type="button">Punteggi Fanta</button>
              <a className="btn-ghost" href="#iscrizioni">Squadre iscritte</a>
              <InstallApp />
            </div>
          </>
        ) : (
          <>
            <button type="button" className="btn-ghost" onClick={() => setTab("auth")}>← Torna all’accesso</button>
            <FantasyScoringPage />
          </>
        )}
      </div>
    </div>
  );
}
