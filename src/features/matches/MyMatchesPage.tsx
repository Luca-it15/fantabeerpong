import { useMemo, useState } from "react";
import type { MyMatchFilter, MyMatchRow } from "../../types/matchResults";

type ResultDraft = { home: string; away: string; winnerTeamId: string };

type MyMatchesPageProps = {
  rows: MyMatchRow[];
  activeFilter: MyMatchFilter;
  loading: boolean;
  busyAction: string | null;
  onFilterChange: (filter: MyMatchFilter) => void;
  onPropose: (matchId: string, homeScore: number, awayScore: number, winnerTeamId: string) => void;
  onApprove: (matchId: string, proposalId: string) => void;
  onReject: (matchId: string, proposalId: string, reason: string) => void;
};

const filters: Array<{ id: MyMatchFilter; label: string }> = [
  { id: "play", label: "Da giocare" },
  { id: "approve", label: "Da approvare" },
  { id: "completed", label: "Concluse" }
];

export function MyMatchesPage({
  rows,
  activeFilter,
  loading,
  busyAction,
  onFilterChange,
  onPropose,
  onApprove,
  onReject
}: MyMatchesPageProps) {
  const [drafts, setDrafts] = useState<Record<string, ResultDraft>>({});
  const [rejecting, setRejecting] = useState<{ matchId: string; proposalId: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const counts = useMemo(() => Object.fromEntries(filters.map((filter) => [
    filter.id,
    rows.filter((row) => row.filter === filter.id).length
  ])), [rows]) as Record<MyMatchFilter, number>;
  const visibleRows = rows.filter((row) => row.filter === activeFilter);

  function updateDraft(matchId: string, field: keyof ResultDraft, value: string) {
    setDrafts((current) => ({
      ...current,
      [matchId]: { ...(current[matchId] ?? { home: "", away: "", winnerTeamId: "" }), [field]: value }
    }));
  }

  return (
    <div className="glass-card my-matches-page">
      <div className="glass-card-header">
        <h2>Le tue partite</h2>
        <p>Proponi i risultati e controlla le richieste della squadra avversaria.</p>
      </div>

      <div className="my-matches-filters" role="tablist" aria-label="Stato delle partite">
        {filters.map((filter) => (
          <button
            aria-selected={activeFilter === filter.id}
            className={activeFilter === filter.id ? "active" : ""}
            key={filter.id}
            onClick={() => onFilterChange(filter.id)}
            role="tab"
            type="button"
          >
            {filter.label} <span>{counts[filter.id]}</span>
          </button>
        ))}
      </div>

      {loading ? <div className="admin-locked"><p>Caricamento delle tue partite...</p></div> : null}
      {!loading && visibleRows.length === 0 ? (
        <div className="admin-locked"><p>Nessuna partita in questa sezione.</p></div>
      ) : null}

      <div className="my-matches-list">
        {visibleRows.map((row) => {
          const draft = drafts[row.match.id] ?? { home: "", away: "", winnerTeamId: "" };
          const actionKey = `my-match-${row.match.id}`;
          const busy = busyAction === actionKey;
          return (
            <article className={`my-match-card state-${row.state}`} key={row.match.id}>
              <div className="my-match-head">
                <div>
                  <p className="eyebrow">{row.match.stageLabel} · Match {row.match.pairOrder}</p>
                  <h3>{row.match.homeTeamName} vs {row.match.awayTeamName}</h3>
                </div>
                <span className="status-capsule">
                  {row.state === "approval-required" ? "Da approvare" : row.state === "waiting-opponent" ? "In attesa" : row.state === "completed" ? "Ufficiale" : "Da giocare"}
                </span>
              </div>

              {row.canPropose ? (
                <div className="my-match-proposal-form">
                  <label>Casa<input inputMode="numeric" min="0" type="number" value={draft.home} onChange={(event) => updateDraft(row.match.id, "home", event.target.value)} /></label>
                  <label>Ospite<input inputMode="numeric" min="0" type="number" value={draft.away} onChange={(event) => updateDraft(row.match.id, "away", event.target.value)} /></label>
                  <label>Vincente
                    <select value={draft.winnerTeamId} onChange={(event) => updateDraft(row.match.id, "winnerTeamId", event.target.value)}>
                      <option value="">Seleziona</option>
                      <option value={row.match.homeTeamId ?? ""}>{row.match.homeTeamName}</option>
                      <option value={row.match.awayTeamId ?? ""}>{row.match.awayTeamName}</option>
                    </select>
                  </label>
                  <button
                    className="btn-primary"
                    disabled={busy || draft.home === "" || draft.away === "" || !draft.winnerTeamId}
                    onClick={() => onPropose(row.match.id, Number(draft.home), Number(draft.away), draft.winnerTeamId)}
                    type="button"
                  >
                    Invia proposta
                  </button>
                </div>
              ) : null}

              {row.activeProposal ? (
                <div className="my-match-proposal">
                  <strong>Proposta: {row.activeProposal.homeScore} - {row.activeProposal.awayScore}</strong>
                  <span>Inviata da {row.activeProposal.proposerDisplayName}</span>
                  {row.canApprove ? (
                    <div className="my-match-actions">
                      <button className="btn-primary" disabled={busy} onClick={() => onApprove(row.match.id, row.activeProposal!.id)} type="button">Approva risultato</button>
                      <button className="btn-danger" disabled={busy} onClick={() => { setRejecting({ matchId: row.match.id, proposalId: row.activeProposal!.id }); setRejectionReason(""); }} type="button">Rifiuta</button>
                    </div>
                  ) : <span>In attesa dell'approvazione avversaria.</span>}
                </div>
              ) : null}

              {row.state === "completed" ? (
                <div className="my-match-official">
                  <strong>Risultato ufficiale: {row.match.homeScore} - {row.match.awayScore}</strong>
                </div>
              ) : null}

              {row.rejectedHistory.length > 0 ? (
                <details className="my-match-history">
                  <summary>Proposte rifiutate ({row.rejectedHistory.length})</summary>
                  {row.rejectedHistory.map((proposal) => (
                    <div key={proposal.id}>
                      <strong>{proposal.homeScore} - {proposal.awayScore}</strong>
                      <span>{proposal.rejectionReason ?? "Motivazione non disponibile"}</span>
                    </div>
                  ))}
                </details>
              ) : null}
            </article>
          );
        })}
      </div>

      {rejecting ? (
        <div className="modal-backdrop">
          <div className="match-stats-dialog" role="dialog" aria-modal="true" aria-labelledby="reject-result-title">
            <h2 id="reject-result-title">Rifiuta proposta</h2>
            <p>Indica il motivo del rifiuto. La proposta resterà nello storico.</p>
            <textarea autoFocus maxLength={500} rows={4} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} />
            <div className="team-actions">
              <button className="btn-ghost" onClick={() => setRejecting(null)} type="button">Annulla</button>
              <button
                className="btn-danger"
                disabled={rejectionReason.trim().length < 3 || busyAction === `my-match-${rejecting.matchId}`}
                onClick={() => { onReject(rejecting.matchId, rejecting.proposalId, rejectionReason); setRejecting(null); }}
                type="button"
              >
                Conferma rifiuto
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
