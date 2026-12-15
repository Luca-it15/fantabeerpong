import {
  canOpenFantasyStep,
  getFantasySaveStatus,
  type FantasyWizardStep
} from "../../domain/fantasy/fantasyWizard";
import type { Team, TournamentSettings } from "../../types/domain";

type FantasyTabContentProps = {
  competition: TournamentSettings | null;
  competitionTeams: Team[];
  lockClosed: boolean;
  selectedTeamIds: string[];
  selectedFantasyTeams: Team[];
  captainTeamId: string | null;
  currentStep: FantasyWizardStep;
  hasUnsavedChanges: boolean;
  hasSavedRoster: boolean;
  busyAction: string | null;
  isMutating: boolean;
  canDeleteFantasyTeam?: boolean;
  onStepChange: (step: FantasyWizardStep) => void;
  onToggleFantasyPick: (teamId: string) => void;
  onCaptainChange: (teamId: string) => void;
  onSaveFantasyTeam: () => void;
  onDeleteFantasyTeam?: () => void;
  teamRosterText: (team: Team) => string;
};

const wizardSteps: Array<{
  id: FantasyWizardStep;
  shortLabel: string;
}> = [
  { id: "teams", shortLabel: "Squadre" },
  { id: "captain", shortLabel: "Capitano" },
  { id: "confirm", shortLabel: "Conferma" }
];

function isFantasyWizardStep(step: unknown): step is FantasyWizardStep {
  return step === "teams" || step === "captain" || step === "confirm";
}

export function FantasyTabContent({
  competition,
  competitionTeams,
  lockClosed,
  selectedTeamIds,
  selectedFantasyTeams,
  captainTeamId,
  currentStep,
  hasUnsavedChanges,
  hasSavedRoster,
  busyAction,
  isMutating,
  canDeleteFantasyTeam = false,
  onStepChange,
  onToggleFantasyPick,
  onCaptainChange,
  onSaveFantasyTeam,
  onDeleteFantasyTeam,
  teamRosterText
}: FantasyTabContentProps) {
  if (!competition) {
    return (
      <div className="glass-card">
        <div className="glass-card-header">
          <div>
            <h2>Squadra Fanta</h2>
            <p>Crea la tua selezione per la competizione attiva.</p>
          </div>
        </div>
        <div className="admin-locked">
          <p>Non c'è una competizione attiva su cui iscriversi.</p>
        </div>
      </div>
    );
  }

  const requiredCount = competition.maxFantasyTeams;
  const selectedCount = new Set(selectedTeamIds).size;
  const teamsComplete = selectedCount === requiredCount;
  const captainComplete = teamsComplete
    && captainTeamId !== null
    && selectedTeamIds.includes(captainTeamId);
  const canSave = canOpenFantasyStep(
    "confirm",
    selectedTeamIds,
    requiredCount,
    captainTeamId
  );
  const saveDisabled = lockClosed
    || isMutating
    || !canSave
    || (hasSavedRoster && !hasUnsavedChanges);
  const showDelete = hasSavedRoster
    && canDeleteFantasyTeam
    && typeof onDeleteFantasyTeam === "function";
  const draftStatus = getFantasySaveStatus(
    hasUnsavedChanges,
    hasSavedRoster,
    selectedCount,
    requiredCount,
    captainTeamId
  );

  const stepIsComplete = (step: FantasyWizardStep) => {
    if (step === "teams") return teamsComplete;
    if (step === "captain") return captainComplete;
    return hasSavedRoster && !hasUnsavedChanges;
  };

  const goToStep = (step: FantasyWizardStep) => {
    if (canOpenFantasyStep(step, selectedTeamIds, requiredCount, captainTeamId)) {
      onStepChange(step);
    }
  };

  const effectiveStep = isFantasyWizardStep(currentStep)
    && canOpenFantasyStep(currentStep, selectedTeamIds, requiredCount, captainTeamId)
    ? currentStep
    : [...wizardSteps]
      .reverse()
      .find((step) => canOpenFantasyStep(
        step.id,
        selectedTeamIds,
        requiredCount,
        captainTeamId
      ))?.id ?? "teams";

  return (
    <div className="glass-card fantasy-wizard">
      <div className="glass-card-header fantasy-wizard-header">
        <div>
          <p className="eyebrow">Fantasy Beer Pong</p>
          <h2>Costruisci la tua squadra</h2>
          <p>Scegli {requiredCount} squadre, nomina il capitano e conferma il roster.</p>
        </div>
        <span className={`fantasy-market-badge ${lockClosed ? "is-closed" : "is-open"}`}>
          {lockClosed ? "Mercato chiuso" : "Mercato aperto"}
        </span>
      </div>

      <nav className="fantasy-stepper" aria-label="Creazione squadra Fanta">
        <ol>
          {wizardSteps.map((step, index) => {
            const isCurrent = effectiveStep === step.id;
            const isComplete = stepIsComplete(step.id);
            const canOpen = canOpenFantasyStep(
              step.id,
              selectedTeamIds,
              requiredCount,
              captainTeamId
            );
            const stepNumber = index + 1;
            const stepAriaLabel = isCurrent
              ? `Fase ${stepNumber} corrente: ${step.shortLabel}`
              : !canOpen
                ? `Fase ${stepNumber} non disponibile: ${step.shortLabel}`
                : isComplete
                  ? `Torna alla fase ${stepNumber}: ${step.shortLabel}`
                  : `Vai alla fase ${stepNumber}: ${step.shortLabel}`;

            return (
              <li
                className={`${isCurrent ? "is-current" : ""} ${isComplete ? "is-complete" : ""}`}
                key={step.id}
              >
                <button
                  aria-label={stepAriaLabel}
                  aria-current={isCurrent ? "step" : undefined}
                  disabled={!canOpen}
                  onClick={() => goToStep(step.id)}
                  type="button"
                >
                  <span className="fantasy-step-number" aria-hidden="true">
                    {isComplete ? "\u2713" : index + 1}
                  </span>
                  <span>
                    <small>Fase {stepNumber} di 3</small>
                    <strong>{step.shortLabel}</strong>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="fantasy-draft-status" aria-live="polite" role="status">
        <span>Stato squadra</span>
        <strong>{draftStatus}</strong>
      </div>

      {lockClosed && (
        <div className="fantasy-readonly-notice" role="status">
          Il mercato è chiuso. Puoi consultare la squadra, ma non modificarla.
        </div>
      )}

      {effectiveStep === "teams" && (
        <section className="fantasy-step-panel" aria-labelledby="fantasy-teams-title">
          <div className="fantasy-step-heading">
            <div>
              <p className="eyebrow">Fase 1 di 3</p>
              <h3 id="fantasy-teams-title">Scegli le squadre</h3>
              <p>Seleziona esattamente {requiredCount} squadre per continuare.</p>
            </div>
            <strong className={teamsComplete ? "is-complete" : ""}>
              {selectedCount}/{requiredCount}
            </strong>
          </div>

          <div className="pick-grid fantasy-team-grid">
            {competitionTeams.map((team) => {
              const selected = selectedTeamIds.includes(team.id);
              const selectionFull = selectedCount >= requiredCount;
              const disabled = lockClosed || isMutating || (!selected && selectionFull);

              return (
                <button
                  aria-pressed={selected}
                  className={`pick-card fantasy-team-card ${selected ? "selected" : ""}`}
                  disabled={disabled}
                  key={team.id}
                  onClick={() => onToggleFantasyPick(team.id)}
                  type="button"
                >
                  <div className="pick-main">
                    <div className="pick-info">
                      <h4>{team.name}</h4>
                      <p>{teamRosterText(team)}</p>
                    </div>
                    <span className="fantasy-pick-state">
                      {selected ? (
                        <>
                          <span aria-hidden="true">{"\u2713"}</span>
                          Selezionata
                        </>
                      ) : "Seleziona"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="fantasy-step-actions">
            <span>
              {teamsComplete
                ? "Scelta completata: ora nomina il capitano."
                : `Mancano ${Math.max(0, requiredCount - selectedCount)} squadre.`}
            </span>
            <button
              className="btn-primary"
              disabled={!teamsComplete}
              onClick={() => goToStep("captain")}
              type="button"
            >
              Continua
            </button>
          </div>
        </section>
      )}

      {effectiveStep === "captain" && (
        <section className="fantasy-step-panel" aria-labelledby="fantasy-captain-title">
          <div className="fantasy-step-heading">
            <div>
              <p className="eyebrow">Fase 2 di 3</p>
              <h3 id="fantasy-captain-title">Nomina il capitano</h3>
              <p>Il capitano sarà la squadra di riferimento del tuo roster.</p>
            </div>
          </div>

          <fieldset className="fantasy-captain-fieldset">
            <legend className="sr-only">Scegli la squadra capitano</legend>
            <div className="fantasy-captain-grid">
            {selectedFantasyTeams.map((team) => {
              const isCaptain = team.id === captainTeamId;

              return (
                <label
                  className={`captain-row fantasy-captain-card ${isCaptain ? "is-captain" : ""}`}
                  key={team.id}
                >
                  <input
                    checked={isCaptain}
                    disabled={lockClosed || isMutating}
                    name="fantasy-captain"
                    onChange={() => onCaptainChange(team.id)}
                    type="radio"
                    value={team.id}
                  />
                  <div className="pick-info">
                    <h4>{team.name}</h4>
                    <p>{teamRosterText(team)}</p>
                  </div>
                  <span className="captain-badge">
                    <span aria-hidden="true">{isCaptain ? "\u2605" : "\u2606"}</span>
                    {isCaptain ? "Capitano" : "Scegli"}
                  </span>
                </label>
              );
            })}
            </div>
          </fieldset>

          <div className="fantasy-step-actions">
            <button
              className="btn-ghost"
              onClick={() => goToStep("teams")}
              type="button"
            >
              Indietro
            </button>
            <button
              className="btn-primary"
              disabled={!captainComplete}
              onClick={() => goToStep("confirm")}
              type="button"
            >
              Continua
            </button>
          </div>
        </section>
      )}

      {effectiveStep === "confirm" && (
        <section className="fantasy-step-panel" aria-labelledby="fantasy-confirm-title">
          <div className="fantasy-step-heading">
            <div>
              <p className="eyebrow">Fase 3 di 3</p>
              <h3 id="fantasy-confirm-title">Controlla e conferma</h3>
              <p>Verifica il roster prima di salvarlo.</p>
            </div>
          </div>

          <ul className="fantasy-summary-list">
            {selectedFantasyTeams.map((team) => {
              const isCaptain = team.id === captainTeamId;

              return (
                <li className={`fantasy-summary-row ${isCaptain ? "is-captain" : ""}`} key={team.id}>
                  <div className="pick-info">
                    <h4>{team.name}</h4>
                    <p>{teamRosterText(team)}</p>
                  </div>
                  {isCaptain && (
                    <span className="captain-badge">
                      <span aria-hidden="true">{"\u2605"}</span> Capitano
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="fantasy-confirm-status">
            <div>
              <span>Stato mercato</span>
              <strong>{lockClosed ? "Chiuso · sola lettura" : "Aperto · modifiche consentite"}</strong>
            </div>
          </div>

          <div className="fantasy-step-actions fantasy-confirm-actions">
            <button
              className="btn-ghost"
              onClick={() => goToStep("captain")}
              type="button"
            >
              Indietro
            </button>
            <div className="fantasy-final-buttons">
              {showDelete && (
                <button
                  className="btn-danger"
                  disabled={lockClosed || isMutating}
                  onClick={onDeleteFantasyTeam}
                  type="button"
                >
                  Cancellati dal Fanta
                </button>
              )}
              <button
                className="btn-primary"
                disabled={saveDisabled}
                onClick={onSaveFantasyTeam}
                type="button"
              >
                {busyAction === "save-fantasy" ? "Salvataggio…" : "Salva squadra"}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
