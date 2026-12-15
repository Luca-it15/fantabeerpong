import { useState, type ReactNode } from "react";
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
      <div className="auth-wrapper fade-in" style={{ maxWidth: 1120 }}>
        <div className="auth-header">
          <div className="brand-icon" style={{ margin: "0 auto 16px auto", width: 64, height: 64 }}>
            <img src="/logo.png" alt="Caffe de la Paix Fanta Beer Pong Logo" style={{ width: "100%", height: "100%", objectFit: "contain", filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.1))" }} />
          </div>
          <h1 style={{ fontSize: "2rem", color: "var(--accent)", fontWeight: "600", textShadow: "0 1px 2px rgba(0,0,0,0.2)" }}>{competitionName}</h1>
          {winnerName && <p style={{ color: "var(--text-muted)", marginTop: 8 }}>Vincitore: {winnerName}</p>}
          <p style={{ color: "var(--text-muted)" }}>Per creare la squadra Fanta Beer Pong devi accedere o registrarti. Senza login puoi solo consultare le regole del punteggio.</p>
        </div>

        <div className="segmented-control" style={{ marginBottom: 24 }}>
          <button className={tab === "auth" ? "active" : ""} onClick={() => setTab("auth")} type="button">Accedi</button>
          <button className={tab === "points" ? "active" : ""} onClick={() => setTab("points")} type="button">Punteggi</button>
        </div>

        {tab === "auth" && authPanel}
        {tab === "points" && <FantasyScoringPage />}
      </div>
    </div>
  );
}
