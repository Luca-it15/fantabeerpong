import { useEffect, useState } from "react";
import { useAuth } from "../../lib/auth";
import {
  legacyLinkCommands,
  subscribeAvailableLegacyPlayers
} from "../../services/legacyLinkService";
import type { Player } from "../../types/domain";

export function LegacyPlayerLinkPanel() {
  const { profile } = useAuth();
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeAvailableLegacyPlayers(setPlayers), []);

  if (!profile || profile.participationType !== "player") return null;
  if (profile.linkedLegacyPlayerId) {
    return <div className="glass-card"><h3>Profilo giocatore collegato</h3><p>Il tuo account è collegato al giocatore storico <strong>{profile.linkedLegacyPlayerId}</strong>. Un admin può correggere il collegamento.</p></div>;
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
