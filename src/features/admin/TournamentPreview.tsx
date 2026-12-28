import { DoubleShootout } from "../matches/DoubleShootout";
import { useState } from "react";
import { bracketPositions, KnockoutBracket } from "../../components/KnockoutBracket";
import { ShotoutBoard } from "../../components/ShotoutBoard";
import { leagueEliminations, PLAYOFF_TEAM_COUNTS, leagueDescription, CHAMPIONS_TEAM_COUNTS, getChampionsEliminationError, getChampionsQualifiedCount } from "../../domain/tournament/championsLeague";
import { getDefaultSettings } from "../../domain/tournament/groups";
import {
  advanceTournamentSimulation,
  drawSimulationTeam,
  createTournamentPreview,
  getNextSimulationPhase,
  startTournamentSimulation,
  updateSimulationQualificationRule,
  type SimulationSettings,
  type TournamentSimulation
} from "../../domain/tournament/simulation";
import type { Match, TournamentFormat, TournamentSettings } from "../../types/domain";
import { FixtureCard, FixtureSchedule, type FixtureControls } from "../matches/FixtureSchedule";
import { LeagueStandings } from "../matches/LeagueStandings";
import { ResultContext } from "../matches/ResultProgress";
import { ChampionsEliminationField } from "./ChampionsEliminationField";
import "./tournamentPreview.css";

const controls: FixtureControls = {
  liveMatchIds: new Set<string>(),
  canEditResults: false,
  busyAction: null,
  resultDrafts: {},
  onDraftChange: () => undefined,
  onSaveResult: () => undefined
};
const emptyResults = {};
const maxTeams = 128;
type View = "qualifications" | "calendar" | "standings" | "shoutouts" | "playoffs" | "bracket";

function TournamentExample({ settings, count }: { settings: SimulationSettings; count: number }) {
  const [preview, setPreview] = useState(() => createTournamentPreview(settings, count));
  const [history, setHistory] = useState(() => [startTournamentSimulation(preview)]);
  const [step, setStep] = useState(0);
  const champions = settings.format === "groups";
  const [view, setView] = useState<View>(settings.doubleQualification ? "qualifications" : settings.doubleShootout ? "standings" : champions ? "calendar" : "bracket");
  const [showResults, setShowResults] = useState(false);
  const [error, setError] = useState("");
  const [qualificationChanged, setQualificationChanged] = useState(false);
  if (champions && preview.qualifiedCount !== getChampionsQualifiedCount(count, leagueEliminations(settings, count))) {
    const updatedPreview = createTournamentPreview(settings, count);
    const updatedHistory = updateSimulationQualificationRule(updatedPreview, settings, history);
    const updatedStep = Math.min(step, updatedHistory.length - 1);
    setPreview(updatedPreview);
    setHistory(updatedHistory);
    setStep(updatedStep);
    setQualificationChanged(updatedHistory.length < history.length);
    setError("");
    if ((view === "playoffs" && updatedPreview.qualifiedCount !== 24) || (view === "shoutouts" && !updatedHistory[updatedStep].shoutouts.length)) setView("bracket");
  }
  const current = history[Math.min(step, history.length - 1)];
  const pendingQualifications = current.doubleQualification && current.qualificationScores && !current.league.length;
  const pendingDraw = pendingQualifications || current.standings.some(row => row.drawRequired && !row.drawNumber);
  const nextPhase = getNextSimulationPhase(current);
  function drawTeam(teamId: string) {
    const updated = history.slice(0, step + 1);
    updated[step] = drawSimulationTeam(preview, settings, current, teamId);
    setHistory(updated);
    return updated[step].leagueDraws?.[teamId];
  }
  const result = showResults ? current : undefined;
  const { standings, league: leagueMatches, bracket, shoutouts } = result ?? history[0];
  const positions = bracket !== preview.bracket ? bracketPositions({ league: standings }, settings.doubleShootout
    ? { teams: preview.teams, attempts: result?.attempts ?? {} } : undefined) : undefined;
  const playoffs = champions && preview.qualifiedCount === 24;
  const bracketReady = !champions || bracket !== preview.bracket;
  const matches = bracketReady ? [...leagueMatches, ...bracket] : leagueMatches;
  const byes = preview.bracket.filter(match => match.status === "bye").length;
  const gameCount = preview.league.length + preview.bracket.length - byes;
  const blocks: Record<string, Match[]> = {};
  for (const match of leagueMatches) (blocks[match.stageLabel] ??= []).push(match);
  const views: Array<[View, string]> = champions
    ? [["calendar", "Calendario"], ["standings", "Classifica"], ["bracket", "Tabellone"]]
    : [["standings", settings.doubleShootout ? "Shootout" : "Vittorie totali"], ["bracket", "Tabellone"]];
  if (settings.doubleQualification) views.unshift(["qualifications", "Qualificazioni"]);
  if (playoffs) views.splice(views.length - 1, 0, ["playoffs", "Playoff"]);
  if (shoutouts.length) views.splice(2, 0, ["shoutouts", "Shoutout"]);

  function showStep(nextStep: number, snapshots: TournamentSimulation[] = history) {
    const phase = snapshots[nextStep].lastPhase;
    if (snapshots[nextStep].standings.some(row => row.drawRequired && !row.drawNumber)) {
      setView("standings");
    } else if (settings.doubleQualification && phase?.stage === "shotout" && !snapshots[nextStep].shoutouts.length) {
      setView("qualifications");
    } else if (playoffs && phase?.stage === "knockout") {
      setView(phase.roundOrder === 1 ? "playoffs" : "bracket");
    } else if (settings.doubleShootout) {
      setView(phase?.stage === "shotout" ? "standings" : phase?.roundOrder === 1 ? "playoffs" : "bracket");
    } else if (!showResults || phase?.stage !== current.lastPhase?.stage) {
      setView(phase?.stage === "group" ? "standings" : phase?.stage === "shotout" ? settings.doubleShootout ? "standings" : "shoutouts" : "bracket");
    }
    setStep(nextStep);
    setShowResults(true);
    setQualificationChanged(false);
    setError("");
  }

  function runSimulation(complete = false, restart = false) {
    try {
      const snapshots = restart ? [history[0]] : [...history];
      const target = restart ? 1 : step + 1;
      while (complete || snapshots.length <= target) {
        const next = advanceTournamentSimulation(preview, settings, snapshots[snapshots.length - 1]);
        if (!next) break;
        snapshots.push(next);
      }
      setHistory(snapshots);
      showStep(complete ? snapshots.length - 1 : Math.min(target, snapshots.length - 1), snapshots);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Impossibile completare la simulazione.");
    }
  }

  return (
    <>
      <ul className="tournament-preview-stats">
        <li><strong>{count}</strong> squadre fittizie</li>
        {champions && <li><strong>{count - preview.qualifiedCount}</strong> eliminate</li>}
        {champions && <li><strong>{preview.qualifiedCount}</strong> qualificate</li>}
        <li><strong>{gameCount}</strong> partite</li>
        {byes > 0 && <li><strong>{byes}</strong> {byes === 1 ? "passaggio diretto" : "passaggi diretti"}</li>}
      </ul>
      <p className="stage-note">{settings.doubleShootout ? `Due manche da 60 secondi. Le prime 8 vanno agli ottavi, dalla 9ª alla 24ª si giocano 8 playoff a partita secca. Le ultime ${count - 24} sono eliminate.` : champions
        ? `${settings.doubleQualification ? "Qualificazioni iniziali con due manche da 60 secondi e un’estrazione manuale per squadra. " : ""}Girone unico con ${leagueDescription(count, settings.leagueRounds31)}. Le prime ${preview.qualifiedCount} accedono alla fase finale a partita secca.`
        : settings.matchMode === "double" ? "Eliminazione diretta con andata e ritorno." : "Eliminazione diretta a partita secca."}
      </p>
      <div className="tournament-preview-actions">
        {pendingDraw && showResults ? (
          <button type="button" className="btn-primary" onClick={() => setView(pendingQualifications ? "qualifications" : "standings")}>
            {pendingQualifications ? "Completa le estrazioni nelle qualificazioni" : "Completa le estrazioni in classifica"}
          </button>
        ) : !showResults && step > 0 ? (
          <button type="button" className="btn-primary" onClick={() => showStep(step)}>Mostra risultati simulati</button>
        ) : (
          <button type="button" className="btn-primary" onClick={() => runSimulation(false, !nextPhase)}>
            {!nextPhase ? "Simula di nuovo" : playoffs && nextPhase.stageLabel === "Playoff" ? "Simula playoff" : showResults ? "Turno successivo" : "Avvia simulazione"}
          </button>
        )}
        {nextPhase && (showResults || step === 0) && (
          <button type="button" className="btn-ghost" onClick={() => runSimulation(true)}>Simula fino alla finale</button>
        )}
        {showResults && step > 1 && (
          <button type="button" className="btn-ghost" onClick={() => showStep(step - 1)}>Turno precedente</button>
        )}
        {showResults && (
          <button type="button" className="btn-ghost" onClick={() => {
            setShowResults(false);
            if (view === "shoutouts") setView("standings");
          }}>
            Torna all’anteprima
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {qualificationChanged && (
        <p className="stage-note" role="status">Soglia aggiornata. I risultati del girone sono conservati. Riprendi la simulazione con la nuova soglia.</p>
      )}
      {result && (
        <div className="tournament-preview-result" role="status">
          <span>{result.champion ? "Simulazione completata" : "Ultima fase giocata"}</span>
          <strong>{result.champion ? `Vincitrice · ${result.champion.name}` : result.lastPhase?.stageLabel}</strong>
          {nextPhase && <span>Prossima fase · {nextPhase.stageLabel}</span>}
        </div>
      )}
      <div className="fixture-phases" role="group" aria-label="Fase da visualizzare">
        {views.map(([value, label]) => (
          <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>
        ))}
      </div>
      <ResultContext.Provider value={emptyResults}>
        {view === "qualifications" && <DoubleShootout qualification teams={preview.teams} attempts={result?.attempts ?? {}}
          draws={result?.leagueDraws} onDraw={showResults && pendingQualifications ? drawTeam : undefined} />}
        {settings.doubleQualification && !leagueMatches.length && (view === "calendar" || view === "standings") &&
          <p>Completa le due manche e le estrazioni per generare il girone.</p>}
        {view === "calendar" && leagueMatches.length > 0 && (
          <FixtureSchedule groups={blocks} standings={standings} liveMatchIds={controls.liveMatchIds}
            renderMatch={match => <FixtureCard {...controls} key={match.id} match={match} />} />
        )}
        {view === "standings" && settings.doubleShootout && <DoubleShootout teams={preview.teams} attempts={result?.attempts ?? {}} />}
        {view === "standings" && !settings.doubleShootout && (!settings.doubleQualification || leagueMatches.length > 0) && (
          <>
            {result && !bracketReady && <p className="stage-note">Classifica provvisoria. Il tabellone sarà definito alla fine del girone.</p>}
            <LeagueStandings onDraw={showResults && pendingDraw ? drawTeam : undefined} attempts={result?.attempts} groups={champions ? { "Girone unico": standings } : {}} qualifiedCount={preview.qualifiedCount}
              matches={matches} liveIds={controls.liveMatchIds}
              teams={preview.teams.map(team => ({
                ...team,
                wins: matches.filter(match => match.status === "completed" && match.winnerTeamId === team.id).length
              })).sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name, "it"))} roster={() => ""} />
          </>
        )}
        {view === "shoutouts" && (
          <ShotoutBoard {...controls} matches={shoutouts} canStartTimer={false} onStartTimer={() => undefined} />
        )}
        {view === "playoffs" && (
          <section>
            <h3>Playoff · 8 partite</h3>
            {bracket === preview.bracket && <p className="stage-note">{champions ? "Gli abbinamenti dipendono dalla classifica finale del girone." : "Dopo la seconda manche vedrai i nomi delle squadre."}</p>}
            {bracket.filter(match => match.roundOrder === 1 && match.status !== "bye").map(match =>
              <FixtureCard {...controls} key={match.id} match={match} positions={positions} />
            )}
          </section>
        )}
        {view === "bracket" && <KnockoutBracket {...controls}
          positions={positions}
          matches={playoffs ? bracket.filter(match => match.roundOrder > 1) : bracket} overview />}
      </ResultContext.Provider>
    </>
  );
}

type PreviewSettings = SimulationSettings & Pick<TournamentSettings, "formatConfirmed">;

type PreviewProps = {
  settings: PreviewSettings;
  suggestedTeamCount?: number;
  onEliminationChange?: (value: number | null) => void;
  onRoundsChange: (value: 2 | 3 | 4) => void;
  roundsLocked?: boolean;
  onSimulationMode?: (mode: 2 | 3 | 4) => void;
};

const simulationModes = [
  [4, "4 partite a testa", "62 partite nel girone"],
  [2, "2 partite a testa", "31 partite nel girone"],
  [3, "3 turni con riposo", "45 partite · +3 punti per chi riposa"]
] as const;

function SimulationMode31({ settings, onChange }: {
  settings: PreviewSettings;
  onChange: NonNullable<PreviewProps["onSimulationMode"]>;
}) {
  const active = settings.leagueRounds31 ?? 4;
  return <fieldset className="simulation-mode">
    <legend>Formula per 31 squadre</legend>
    <div>
      {simulationModes.map(([mode, label, detail]) => (
        <label key={mode} data-selected={active === mode}>
          <input type="radio" name="simulation-mode-31" checked={active === mode} onChange={() => onChange(mode)} />
          <span><strong>{label}</strong><small>{detail}</small></span>
        </label>
      ))}
    </div>
    <p className="stage-note">Cambiando formula riparti da una nuova simulazione.</p>
  </fieldset>;
}

function PreviewTeamCount({ settings, suggestedTeamCount = 0, onEliminationChange, onRoundsChange, roundsLocked, onSimulationMode }: PreviewProps) {
  const champions = settings.format === "groups";
  const validCount = (value: number) => champions ? CHAMPIONS_TEAM_COUNTS.includes(value)
    : Number.isInteger(value) && value >= 2 && value <= maxTeams;
  const [countValue, setCountValue] = useState(() => String(validCount(suggestedTeamCount)
    ? suggestedTeamCount : champions ? CHAMPIONS_TEAM_COUNTS.find(count =>
      !getChampionsEliminationError(settings.championsEliminatedTeams, count)) ?? CHAMPIONS_TEAM_COUNTS[0] : 8));
  const count = Number(countValue);
  const eliminationError = champions ? getChampionsEliminationError(settings.championsEliminatedTeams, count) : null;
  return (
    <>
      <div className="grid-form two-cols">
        <label className="form-group tournament-preview-count">
          Numero di squadre fittizie
          {champions ? (
            <select value={countValue} onChange={event => setCountValue(event.target.value)}>
              {CHAMPIONS_TEAM_COUNTS.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          ) : (
            <input type="number" min={2} max={maxTeams} step={1} value={countValue}
              aria-invalid={!validCount(count)} onChange={event => setCountValue(event.target.value)} />
          )}
        </label>
        {champions && !onSimulationMode && (
          <label className="form-group">Girone con 31 squadre
            <select disabled={roundsLocked} value={settings.leagueRounds31 ?? 4}
              onChange={event => onRoundsChange(Number(event.target.value) as 2 | 3 | 4)}>
              <option value={4}>4 partite a testa · 62 partite</option>
              <option value={2}>2 partite a testa · 31 partite</option>
              <option value={3}>3 turni · 45 partite · +3 punti per il riposo</option>
            </select>
            <span className="stage-note">Con 30 o 32 squadre si giocano sempre 3 partite a testa.</span>
          </label>
        )}
        {champions && onEliminationChange && (
          <ChampionsEliminationField automatic={PLAYOFF_TEAM_COUNTS.includes(count) ? count - 24 : undefined} value={settings.championsEliminatedTeams} onChange={onEliminationChange}
            teamCount={count} />
        )}
      </div>
      {count === 31 && onSimulationMode && (champions
        ? <SimulationMode31 settings={settings} onChange={onSimulationMode} />
        : <button type="button" className="btn-ghost" onClick={() => onSimulationMode(4)}>
            Prova il girone Champions con 31 squadre
          </button>)}
      {!validCount(count)
        ? <p role="status">Inserisci un numero intero tra 2 e {maxTeams}.</p>
        : eliminationError
          ? <p role="status">{eliminationError}</p>
          : <TournamentExample key={`${count}-${count === 31 ? settings.leagueRounds31 : ""}-${settings.matchMode}-${Boolean(settings.doubleQualification)}`} settings={settings} count={count} />}
    </>
  );
}

export function TournamentPreview(props: PreviewProps) {
  return (
    <section className="tournament-preview">
      <header>
        <h3>Anteprima del formato</h3>
        <p>Prova il formato con squadre fittizie. I risultati restano in questa schermata.</p>
      </header>
      {props.settings.formatConfirmed
        ? <PreviewTeamCount key={props.settings.format + "-" + props.suggestedTeamCount} {...props} />
        : <p className="stage-note">Scegli un formato per vedere l’anteprima.</p>}
    </section>
  );
}

export function TournamentSimulationPage() {
  const [suggestedCount, setSuggestedCount] = useState(0);
  const [settings, setSettings] = useState<PreviewSettings>(() => {
    const { format, matchMode, cupsGroups, cupsKnockout } = getDefaultSettings();
    return { format, matchMode, cupsGroups, cupsKnockout, formatConfirmed: false };
  });
  return (
    <>
      <h2>Simulazione torneo</h2>
      <p className="stage-note">Scegli un formato e prova il torneo con squadre fittizie, anche prima di creare un’edizione.</p>
      <div className="grid-form two-cols">
        <label className="form-group">
          Formato torneo
          <select value={settings.formatConfirmed ? settings.format : ""} onChange={event => {
            setSuggestedCount(0);
            const format = event.target.value as TournamentFormat | "";
            setSettings(current => format
              ? { ...current, format, doubleShootout: false, doubleQualification: false, formatConfirmed: true, matchMode: "single" }
              : { ...current, formatConfirmed: false });
          }}>
            <option value="">Da definire</option>
            <option value="groups">Formato Champions · Girone unico</option>
            <option value="knockout">Eliminazione diretta</option>
          </select>
        </label>
        {settings.formatConfirmed && settings.format === "groups" &&
          <label className="qualification-option">
            <input type="checkbox" checked={Boolean(settings.doubleQualification)} onChange={event => {
              const doubleQualification = event.target.checked;
              setSettings(current => ({ ...current, doubleQualification }));
            }} />
            Doppia qualificazione
          </label>}
        {settings.formatConfirmed && !settings.doubleShootout && settings.format === "knockout" && (
          <label className="form-group">
            Modalità partita
            <select value={settings.matchMode} onChange={event => {
              const matchMode = event.target.value === "double" ? "double" : "single";
              setSettings(current => ({ ...current, matchMode }));
            }}>
              <option value="single">Partita secca</option>
              <option value="double">Andata e ritorno</option>
            </select>
          </label>
        )}
      </div>
      <TournamentPreview settings={settings} suggestedTeamCount={suggestedCount}
        onSimulationMode={mode => {
          setSuggestedCount(31);
          setSettings(current => ({
            ...current, format: "groups", matchMode: "single",
            doubleShootout: false,
            doubleQualification: current.format !== "groups" || current.doubleQualification,
            leagueRounds31: mode
          }));
        }}
        onRoundsChange={leagueRounds31 => setSettings(current => ({ ...current, leagueRounds31 }))}
        onEliminationChange={championsEliminatedTeams => setSettings(current => ({ ...current, championsEliminatedTeams }))} />
    </>
  );
}
