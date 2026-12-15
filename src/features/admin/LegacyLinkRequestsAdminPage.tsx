import { useEffect, useState } from "react";
import {
  legacyLinkCommands,
  subscribePendingLegacyLinks,
  type LegacyLinkRequest
} from "../../services/legacyLinkService";

export function LegacyLinkRequestsAdminPage() {
  const [requests, setRequests] = useState<LegacyLinkRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribePendingLegacyLinks(setRequests), []);

  async function review(requestId: string, approve: boolean) {
    setBusy(requestId); setError(null);
    try { await legacyLinkCommands.review(requestId, approve); }
    catch (actionError) { setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita."); }
    finally { setBusy(null); }
  }

  return (
    <div className="glass-card">
      <div className="glass-card-header"><h2>Collegamenti giocatori</h2><p>Verifica le richieste prima di associare account e profili storici</p></div>
      {error ? <div className="feedback-banner error">{error}</div> : null}
      <div className="competition-list">
        {requests.map((request) => (
          <div className="competition-list-row" key={request.id}>
            <div><strong>{request.requesterUsername}</strong><p>Richiede il collegamento a {request.legacyPlayerName}</p></div>
            <div className="team-actions">
              <button className="btn-primary" disabled={busy === request.id} onClick={() => void review(request.id, true)} type="button">Approva</button>
              <button className="btn-ghost" disabled={busy === request.id} onClick={() => void review(request.id, false)} type="button">Rifiuta</button>
            </div>
          </div>
        ))}
        {requests.length === 0 ? <p className="empty-copy">Nessuna richiesta in attesa.</p> : null}
      </div>
    </div>
  );
}
