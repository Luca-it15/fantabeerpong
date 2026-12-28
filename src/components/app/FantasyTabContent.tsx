import { useRef, useState } from "react";
import { FANTASY_SCORING_RULES } from "../../utils/scoring";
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
  onSaveFantasyTeam: () => Promise<boolean | undefined>;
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
  const panel = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [query, setQuery] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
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

  function focusPanel() {
    requestAnimationFrame(() => {
      panel.current?.querySelector("h2")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    });
  }

  async function saveTeam() {
    if (await onSaveFantasyTeam()) {
      setEditing(false);
      setJustSaved(true);
      focusPanel();
    }
  }

  const goToStep = (step: FantasyWizardStep) => {
    if (canOpenFantasyStep(step, selectedTeamIds, requiredCount, captainTeamId)) {
      setQuery("");
      setOnlyPicked(false);
      onStepChange(step);
      focusPanel();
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

  const term = query.trim().toLocaleLowerCase("it");
  const visible = competitionTeams.filter(team =>
    (!onlyPicked || selectedTeamIds.includes(team.id))
    && `${team.name} ${teamRosterText(team)}`.toLocaleLowerCase("it").includes(term)
  );
  const saving = busyAction === "save-fantasy";
  const summary = hasSavedRoster && !hasUnsavedChanges && captainComplete && !saving && (!editing || lockClosed);
  const choosing = !summary && effectiveStep === "teams";
  const appointing = !summary && effectiveStep === "captain";
  const title = summary ? "La mia squadra Fanta" : choosing ? `Scegli ${requiredCount} squadre` : appointing
    ? "Nomina il capitano" : "Conferma la formazione";
  const multiplier = FANTASY_SCORING_RULES.captainFinalMultiplier;

  function teamInfo(team: Team) {
    return <>
      <span className="draft-crest" aria-hidden="true">
        {team.imageUrl ? <img src={team.imageUrl} alt="" loading="lazy" /> : team.name.slice(0, 2).toLocaleUpperCase("it")}
      </span>
      <span className="draft-info">
        <strong>{team.name}</strong>
        <small>{teamRosterText(team)}</small>
        {team.status === "recruiting" && <em>In attesa del secondo giocatore</em>}
      </span>
    </>;
  }

  return (
    <div className="glass-card fantasy-wizard" ref={panel}>
      {!summary && <nav className="draft-steps" aria-label="Creazione squadra Fanta">
        {wizardSteps.map(({id, shortLabel}, index) => (
          <button key={id} type="button" aria-current={effectiveStep === id ? "step" : undefined}
            disabled={isMutating || !canOpenFantasyStep(id, selectedTeamIds, requiredCount, captainTeamId)}
            onClick={() => goToStep(id)}>
            <span className="sr-only">Fase {index + 1} di 3 </span>
            <b aria-hidden="true">{stepIsComplete(id) ? "✓" : index + 1}</b>{shortLabel}
          </button>
        ))}
      </nav>}
      <header className="draft-heading">
        <h2 tabIndex={-1}>{title}</h2>
        <span>{lockClosed ? "Mercato chiuso" : "Mercato aperto"}</span>
      </header>
      {lockClosed && <p role="status">Il mercato è chiuso. Puoi consultare la squadra, ma non modificarla.</p>}
      {summary ? <p className="draft-saved" role="status">
        <span aria-hidden="true">✓ </span>{justSaved ? "Squadra Fanta salvata con successo!" : "Formazione salvata"}
      </p> : <p className={hasSavedRoster || hasUnsavedChanges ? "draft-status" : "sr-only"} role="status">
        {saving ? "Salvataggio in corso…" : hasSavedRoster && !hasUnsavedChanges && !captainComplete
          ? "Formazione incompleta. Una o più squadre non sono più disponibili."
          : draftStatus}
      </p>}
      {choosing ? <>
        <div className="draft-filter">
          <input type="search" aria-label="Cerca squadra o giocatore" placeholder="Cerca squadra o giocatore"
            value={query} onChange={event => setQuery(event.target.value)} />
          <div>
            <button type="button" aria-pressed={!onlyPicked} onClick={() => setOnlyPicked(false)}>
              Tutte · {competitionTeams.length}
            </button>
            <button type="button" aria-pressed={onlyPicked} onClick={() => setOnlyPicked(true)}>
              Scelte · {selectedCount}
            </button>
          </div>
        </div>
        {competitionTeams.length < requiredCount &&
          <p>Servono almeno {requiredCount} squadre confermate per completare la formazione.</p>}
        {visible.length === 0 && <p role="status">{term ? "Nessun risultato per questa ricerca."
          : onlyPicked ? "Non hai ancora scelto squadre." : "Nessuna squadra disponibile."}</p>}
        <div className="draft-grid">
          {visible.map(team => {
            const selected = selectedTeamIds.includes(team.id);
            return <button type="button" key={team.id} className="draft-row" aria-pressed={selected}
              disabled={lockClosed || isMutating || (!selected && selectedCount >= requiredCount)}
              onClick={() => onToggleFantasyPick(team.id)}>
              {teamInfo(team)}
              <span className="fantasy-pick-state">
                {selected ? <><span aria-hidden="true">✓</span>Selezionata</> : <span aria-hidden="true">+</span>}
              </span>
            </button>;
          })}
        </div>
        <div className="draft-dock">
          <div aria-live="polite">
            <div className="draft-cups" aria-hidden="true">
              {Array.from({ length: requiredCount }, (_, index) =>
                <i className={index < selectedCount ? "filled" : ""} key={index} />)}
            </div>
            <strong>{selectedCount} di {requiredCount} scelte</strong>
          </div>
          <button className="btn-primary" type="button" disabled={!teamsComplete || isMutating}
            onClick={() => goToStep("captain")}>Continua →</button>
        </div>
      </> : <>
        {appointing ? <>
          <p>La squadra capitano vale <strong>×{multiplier}</strong> nella fase finale.</p>
          <fieldset className="draft-list">
            <legend className="sr-only">Scegli la squadra capitano</legend>
            {selectedFantasyTeams.map(team => (
              <label key={team.id} className={team.id === captainTeamId ? "draft-row is-captain" : "draft-row"}>
                <input type="radio" name="fantasy-captain" value={team.id} checked={team.id === captainTeamId}
                  disabled={lockClosed || isMutating} onChange={() => onCaptainChange(team.id)} />
                {teamInfo(team)}
                {team.id === captainTeamId && <strong className="draft-star">★ ×{multiplier}</strong>}
              </label>
            ))}
          </fieldset>
        </> : <>
          <ul className="draft-list">
            {selectedFantasyTeams.map(team => (
              <li className={team.id === captainTeamId ? "draft-row is-captain" : "draft-row"} key={team.id}>
                {teamInfo(team)}
                {team.id === captainTeamId && <strong className="draft-star">★ Capitano</strong>}
              </li>
            ))}
          </ul>
          {selectedFantasyTeams.some(team => team.status === "recruiting") &&
            <p>Le squadre confermate partecipano anche se il secondo giocatore non si è ancora registrato.</p>}
        </>}
        {summary ? !lockClosed && (
          <button type="button" className="btn-primary" disabled={isMutating} onClick={() => {
            setEditing(true);
            setJustSaved(false);
            goToStep("teams");
          }}>Modifica squadra</button>
        ) : <div className="draft-actions">
          <button className="btn-ghost" type="button" disabled={isMutating} onClick={() => goToStep(appointing ? "teams" : "captain")}>Indietro</button>
          {appointing ? <button className="btn-primary" type="button" disabled={!captainComplete || isMutating}
            onClick={() => goToStep("confirm")}>Continua →</button>
            : editing && !hasUnsavedChanges && !saving && hasSavedRoster ?
              <button className="btn-primary" type="button" onClick={() => {
                setEditing(false);
                focusPanel();
              }}>Torna alla squadra</button>
            : <button className="btn-primary" type="button" disabled={saveDisabled} onClick={saveTeam}>
              {busyAction === "save-fantasy" ? "Salvataggio…" : "Salva squadra"}
            </button>}
        </div>}
        {!appointing && showDelete && !lockClosed && <button className="draft-delete" type="button"
          disabled={isMutating} onClick={onDeleteFantasyTeam}>Cancellati dal Fanta</button>}
      </>}
    </div>
  );
}
