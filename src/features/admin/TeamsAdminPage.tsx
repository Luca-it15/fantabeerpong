import { useState } from "react";
import { canExcludeTeam } from "../../domain/teams/teamRules";
import { teamCommands } from "../../services/teamService";
import type { Team, TournamentSettings } from "../../types/domain";
import { RegistrationList } from "../teams/RegistrationList";

export function TeamsAdminPage(props: {
  competition: TournamentSettings | null;
  matchCount: number;
  teams: Team[];
  busyAction: string | null;
  onExcludeTeam: (team: Team) => Promise<void>;
}) {
  const { competition, matchCount, teams, busyAction, onExcludeTeam } = props;
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!competition) return <p>Nessuna edizione attiva.</p>;
  const competitionId = competition.id;

  async function toggleConfirmation(team: Team) {
    const confirm = team.registrationStatus !== "confirmed";
    if (!confirm && !window.confirm(`Revocare la conferma di ${team.name}?`)) return;
    setSaving(team.id);
    setError("");
    try {
      await teamCommands.setConfirmation(competitionId, team.id, confirm);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossibile aggiornare la quota.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="admin-section fade-in">
      {error && <p className="feedback-banner error" role="alert">{error}</p>}
      <RegistrationList admin teams={teams} competitionId={competitionId} actions={(team) => {
        if (team.status !== "complete" && team.status !== "recruiting") return null;
        const exclusion = canExcludeTeam({
          competitionStage: competition.competitionStage,
          matchCount,
          teamCompetitionId: team.competitionId ?? "",
          activeCompetitionId: competitionId,
          teamStatus: team.status
        });
        const confirmed = team.registrationStatus === "confirmed";
        return (
          <div className="registration-actions">
            <button type="button" className={confirmed ? "btn-ghost" : "btn-primary"}
              disabled={Boolean(saving || busyAction)} onClick={() => void toggleConfirmation(team)}>
              {saving === team.id ? "Salvataggio…" : confirmed ? "Revoca conferma" : "Conferma quota"}
            </button>
            {exclusion.allowed && (
              <button type="button" className="btn-danger" disabled={Boolean(saving || busyAction)}
                onClick={() => void onExcludeTeam(team)}>Escludi e sciogli</button>
            )}
          </div>
        );
      }} />
    </div>
  );
}
