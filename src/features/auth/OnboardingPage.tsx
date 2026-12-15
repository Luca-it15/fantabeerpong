import { useState, type FormEvent } from "react";
import type { ParticipationType } from "../../types/auth";
import { useAuth } from "../../lib/auth";

export function OnboardingPage() {
  const { user, profile, completeOnboarding, logOut } = useAuth();
  const [username, setUsername] = useState(profile?.username || profile?.displayName || user?.displayName || "");
  const [participationType, setParticipationType] = useState<ParticipationType>("player");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await completeOnboarding(username, participationType);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Impossibile completare il profilo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="public-shell onboarding-shell">
      <form className="auth-wrapper onboarding-card" onSubmit={handleSubmit}>
        <p className="eyebrow">Completa il profilo</p>
        <h1>Come vuoi partecipare?</h1>
        <p className="onboarding-intro">
          Potrai cambiare questa scelta dalle Impostazioni. Entrambi i tipi possono giocare al Fanta.
        </p>

        <div className="form-group">
          <label htmlFor="onboarding-username">Nome utente</label>
          <input
            id="onboarding-username"
            maxLength={32}
            minLength={3}
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>

        <div className="participation-choice" role="radiogroup" aria-label="Tipo utente">
          <button
            aria-pressed={participationType === "player"}
            className={`participation-card ${participationType === "player" ? "selected" : ""}`}
            onClick={() => setParticipationType("player")}
            type="button"
          >
            <strong>Giocatore</strong>
            <span>Partecipo al torneo, creo o cerco una squadra e gioco al Fanta.</span>
          </button>
          <button
            aria-pressed={participationType === "viewer"}
            className={`participation-card ${participationType === "viewer" ? "selected" : ""}`}
            onClick={() => setParticipationType("viewer")}
            type="button"
          >
            <strong>Visitatore</strong>
            <span>Seguo il torneo e gioco al Fanta senza entrare in una squadra reale.</span>
          </button>
        </div>

        {error ? <div className="feedback-banner error">{error}</div> : null}
        <button className="btn-primary" disabled={busy} type="submit">
          {busy ? "Salvataggio..." : "Salva e continua"}
        </button>
        <button className="btn-ghost" onClick={() => void logOut()} type="button">
          Esci
        </button>
      </form>
    </div>
  );
}
