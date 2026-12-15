import { FANTASY_SCORING_RULES } from "../../utils/scoring";

export function FantasyScoringPage() {
  return (
    <div className="glass-card">
      <div className="glass-card-header" style={{ marginBottom: 16 }}>
        <h2>Punteggi Fanta</h2>
        <p>Come vengono assegnati i punti nel Fanta Beer Pong</p>
      </div>

      <div style={{ display: "grid", gap: 16 }}>
        <section className="section-card compact-card">
          <div className="section-head">
            <div>
              <p className="eyebrow">Base</p>
              <h2>Regole principali</h2>
            </div>
          </div>
          <div className="captain-order-list">
            <div className="captain-row" style={{ cursor: "default" }}>
              <div className="pick-info">
                <h4 style={{ color: "var(--text-primary)" }}>Vittoria partita</h4>
                <p>Ogni match vinto dalla tua squadra vale punti fanta.</p>
              </div>
              <strong>+{FANTASY_SCORING_RULES.winPoints}</strong>
            </div>
            <div className="captain-row" style={{ cursor: "default" }}>
              <div className="pick-info">
                <h4 style={{ color: "var(--text-primary)" }}>Devastanti</h4>
                <p>Bonus devastanti se la squadra vincente chiude il match con tutti i bicchieri previsti ancora pieni.</p>
              </div>
              <strong>+{FANTASY_SCORING_RULES.shutoutBonus}</strong>
            </div>
            <div className="captain-row" style={{ cursor: "default" }}>
              <div className="pick-info">
                <h4 style={{ color: "var(--text-primary)" }}>Finalista</h4>
                <p>Solo la squadra che arriva in finale riceve questo bonus aggiuntivo.</p>
              </div>
              <strong>+{FANTASY_SCORING_RULES.finalistBonus}</strong>
            </div>
          </div>
        </section>

        <section className="section-card compact-card">
          <div className="section-head">
            <div>
              <p className="eyebrow">Capitano</p>
              <h2>Moltiplicatore Capitano</h2>
            </div>
          </div>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            Dopo che la squadra capitano ha passato i gironi, i suoi punti valgono x{FANTASY_SCORING_RULES.captainFinalMultiplier}.
          </p>
        </section>

        <section className="section-card compact-card">
          <div className="section-head">
            <div>
              <p className="eyebrow">Nota</p>
              <h2>Torneo vs Fanta</h2>
            </div>
          </div>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            I 3 punti per vittoria nei gironi valgono solo per la classifica del torneo. Il punteggio del Fanta Beer Pong resta separato e segue esclusivamente le regole sopra.
          </p>
        </section>
      </div>
    </div>
  );
}
