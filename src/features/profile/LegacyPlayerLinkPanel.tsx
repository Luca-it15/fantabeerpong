import { useEffect, useState } from "react";
import { useAuth } from "../../lib/auth";
import {
  legacyLinkCommands,
  subscribeAvailableLegacyPlayers
} from "../../services/legacyLinkService";
import type { Player } from "../../types/domain";

export function LegacyPlayerLinkPanel({ player }: { player?: Player }) {
  const { profile } = useAuth();
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needsPicker = profile?.participationType === "player" && !profile.linkedLegacyPlayerId;
  useEffect(() => {
    if (needsPicker) return subscribeAvailableLegacyPlayers(setPlayers);
  }, [needsPicker]);

  if (!profile || profile.participationType !== "player") return null;
  if (profile.linkedLegacyPlayerId) {
    const name = player?.fullName || player?.nickname;
    return (
      <section className="glass-card profile-link-info">
        <h3>Profilo storico collegato</h3>
        {name && <p><strong>{name}</strong></p>}
        <p>Le partecipazioni di questo giocatore sono incluse nel tuo profilo. Se il collegamento è errato, contatta un admin.</p>
      </section>
    );
  }

  return (
    <div className="glass-card grid-form">
      <div className="glass-card-header"><h2>Collega il profilo storico</h2><p>Se eri già presente nel torneo, invia una richiesta all'admin</p></div>
      <div className="form-group">
        <label htmlFor="legacy-player">Giocatore esistente</label>
        <select id="legacy-player" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          <option value="">Seleziona il tuo profilo</option>
          {players.map((player) => <option key={player.id} value={player.id}>{player.fullName}{player.nickname ? ` (${player.nickname})` : ""}</option>)}
        </select>
      </div>
      {message ? <div className="feedback-banner success">{message}</div> : null}
      {error ? <div className="feedback-banner error">{error}</div> : null}
      <button className="btn-primary" disabled={!selectedId || busy} onClick={async () => {
        setBusy(true); setError(null);
        try { await legacyLinkCommands.request(selectedId); setMessage("Richiesta inviata. Un admin la controllerà."); }
        catch (actionError) { setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita."); }
        finally { setBusy(false); }
      }} type="button">Invia richiesta</button>
    </div>
  );
}
