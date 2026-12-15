import { useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import { getAuthErrorMessage } from "../auth/authErrors";
import { uploadImage } from "../../services/imageService";
import {
  changeCurrentUserPassword,
  changeParticipationType,
  updateUserSettings
} from "../../services/profileService";
import type { ParticipationType } from "../../types/auth";

type SettingsPageProps = {
  onBecamePlayer: () => void;
};

export function SettingsPage({ onBecamePlayer }: SettingsPageProps) {
  const { user, profile } = useAuth();
  const [username, setUsername] = useState(profile?.username || profile?.displayName || "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user || !profile) return null;
  const userId = user.uid;

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key);
    setError(null);
    setFeedback(null);
    try {
      await action();
      setFeedback(success);
    } catch (actionError) {
      setError(getAuthErrorMessage(actionError) === "Operazione non riuscita."
        ? actionError instanceof Error ? actionError.message : "Operazione non riuscita."
        : getAuthErrorMessage(actionError));
    } finally {
      setBusy(null);
    }
  }

  function saveUsername(event: FormEvent) {
    event.preventDefault();
    void run("username", () => updateUserSettings({ username }), "Nome utente aggiornato.");
  }

  function changeType(nextType: ParticipationType) {
    void run(
      "type",
      async () => {
        await changeParticipationType(nextType);
        if (nextType === "player") {
          onBecamePlayer();
        }
      },
      `Ora sei registrato come ${nextType === "player" ? "Giocatore" : "Visitatore"}.`
    );
  }

  function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    void run("image", async () => {
      const url = await uploadImage(`users/${userId}/profile`, file);
      await updateUserSettings({ profileImageUrl: url });
    }, "Foto profilo aggiornata.");
  }

  return (
    <div className="settings-grid">
      {feedback ? <div className="feedback-banner success full-span-card">{feedback}</div> : null}
      {error ? <div className="feedback-banner error full-span-card">{error}</div> : null}

      <form className="glass-card grid-form" onSubmit={saveUsername}>
        <div className="glass-card-header"><h2>Profilo</h2><p>Modifica nome e immagine</p></div>
        <div className="form-group">
          <label htmlFor="settings-username">Nome utente</label>
          <input id="settings-username" minLength={3} maxLength={32} value={username} onChange={(event) => setUsername(event.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="settings-image">Foto profilo</label>
          <input id="settings-image" accept="image/jpeg,image/png,image/webp" onChange={handleImage} type="file" />
          <small>JPEG, PNG o WebP, massimo 5 MB.</small>
        </div>
        <button className="btn-primary" disabled={busy === "username"} type="submit">Salva profilo</button>
      </form>

      <div className="glass-card grid-form">
        <div className="glass-card-header"><h2>Tipo utente</h2><p>Questa scelta è sempre modificabile</p></div>
        <div className="participation-choice">
          <button className={`participation-card ${profile.participationType === "player" ? "selected" : ""}`} onClick={() => changeType("player")} type="button">
            <strong>Giocatore</strong><span>Partecipa al torneo e gestisce una squadra.</span>
          </button>
          <button className={`participation-card ${profile.participationType === "viewer" ? "selected" : ""}`} disabled={Boolean(profile.activeTeamId)} onClick={() => changeType("viewer")} type="button">
            <strong>Visitatore</strong><span>Segue il torneo e gioca al Fanta.</span>
          </button>
        </div>
        {profile.activeTeamId ? <p className="stage-note">Per diventare Visitatore devi prima uscire dalla squadra attiva.</p> : null}
      </div>

      <form className="glass-card grid-form" onSubmit={(event) => {
        event.preventDefault();
        void run("password", () => changeCurrentUserPassword(password), "Password aggiornata.");
      }}>
        <div className="glass-card-header"><h2>Password</h2><p>Sicurezza dell'account</p></div>
        {profile.canChangePassword ? (
          <>
            <div className="form-group">
              <label htmlFor="settings-password">Nuova password</label>
              <input id="settings-password" minLength={6} required type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <button className="btn-primary" disabled={busy === "password"} type="submit">Cambia password</button>
          </>
        ) : (
          <p>La password di questo account è gestita da Google.</p>
        )}
      </form>
    </div>
  );
}
