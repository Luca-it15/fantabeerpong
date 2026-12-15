import { useMemo, useState } from "react";
import { getCupLimitForStage, validateMatchStats } from "../../domain/matches/matchStatsRules";
import type { Match, Team } from "../../types/domain";
import type { PlayerMatchStats } from "../../types/matchStats";

type Side = "home" | "away";
type Field = "cupsHit" | "cupsDefended";

interface MatchStatsEditorProps {
  match: Match;
  homeTeam: Team;
  awayTeam: Team;
  homeScore: number;
  awayScore: number;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (homePlayers: PlayerMatchStats[], awayPlayers: PlayerMatchStats[]) => Promise<void>;
}

function initialPlayers(team: Team): [PlayerMatchStats, PlayerMatchStats] {
  return [0, 1].map((index) => ({
    participantId: team.playerIds[index] ?? "",
    cupsHit: 0,
    cupsDefended: 0
  })) as [PlayerMatchStats, PlayerMatchStats];
}

export function MatchStatsEditor({
  match,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
  busy,
  onCancel,
  onSubmit
}: MatchStatsEditorProps) {
  const [homePlayers, setHomePlayers] = useState(() => initialPlayers(homeTeam));
  const [awayPlayers, setAwayPlayers] = useState(() => initialPlayers(awayTeam));
  const limit = getCupLimitForStage(match.stage);
  const validation = useMemo(() => validateMatchStats({
    stage: match.stage,
    home: { cupsRemaining: homeScore, players: homePlayers },
    away: { cupsRemaining: awayScore, players: awayPlayers },
    participants: {
      home: [homeTeam.playerIds[0] ?? "", homeTeam.playerIds[1] ?? ""],
      away: [awayTeam.playerIds[0] ?? "", awayTeam.playerIds[1] ?? ""]
    }
  }), [awayPlayers, awayScore, awayTeam.playerIds, homePlayers, homeScore, homeTeam.playerIds, match.stage]);

  function update(side: Side, index: number, field: Field, value: string) {
    const parsed = Math.max(0, Number.parseInt(value || "0", 10));
    const setter = side === "home" ? setHomePlayers : setAwayPlayers;
    setter((current) => current.map((player, playerIndex) => (
      playerIndex === index ? { ...player, [field]: parsed } : player
    )) as [PlayerMatchStats, PlayerMatchStats]);
  }

  function renderTeam(side: Side, team: Team, players: [PlayerMatchStats, PlayerMatchStats], requiredHits: number) {
    const hitTotal = players.reduce((total, player) => total + player.cupsHit, 0);
    const defenseTotal = players.reduce((total, player) => total + player.cupsDefended, 0);
    return (
      <section className="match-stats-team">
        <div className="match-stats-team-head">
          <div><h3>{team.name}</h3><p>Centrati richiesti: {requiredHits} · Difese disponibili: {limit - defenseTotal}</p></div>
          <span className={`status-capsule ${hitTotal === requiredHits ? "success" : "danger"}`}>{hitTotal}/{requiredHits} centrati</span>
        </div>
        {players.map((player, index) => (
          <div className="match-player-stats" key={player.participantId || index}>
            <strong>{team.playerSummaries[index]?.label || `Giocatore ${index + 1}`}</strong>
            <label>Centrati<input min={0} max={limit} type="number" value={player.cupsHit} onChange={(event) => update(side, index, "cupsHit", event.target.value)} /></label>
            <label>Difesi<input min={0} max={limit} type="number" value={player.cupsDefended} onChange={(event) => update(side, index, "cupsDefended", event.target.value)} /></label>
          </div>
        ))}
      </section>
    );
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div aria-labelledby="match-stats-title" aria-modal="true" className="match-stats-dialog" role="dialog">
        <div className="glass-card-header">
          <h2 id="match-stats-title">Statistiche giocatori</h2>
          <p>{match.homeTeamName} {homeScore} - {awayScore} {match.awayTeamName} · limite {limit}</p>
        </div>
        {renderTeam("home", homeTeam, homePlayers, limit - awayScore)}
        {renderTeam("away", awayTeam, awayPlayers, limit - homeScore)}
        {!validation.valid ? <div className="feedback-banner error">Ripartisci esattamente i bicchieri centrati e non superare {limit} difese per squadra.</div> : null}
        <div className="team-actions">
          <button className="btn-ghost" disabled={busy} onClick={onCancel} type="button">Annulla</button>
          <button className="btn-primary" disabled={busy || !validation.valid} onClick={() => void onSubmit(homePlayers, awayPlayers)} type="button">
            {busy ? "Salvataggio..." : "Salva risultato e statistiche"}
          </button>
        </div>
      </div>
    </div>
  );
}
