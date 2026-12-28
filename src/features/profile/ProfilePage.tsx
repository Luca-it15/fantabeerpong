import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../lib/auth";
import { subscribeUserMemberships } from "../../services/profileService";
import type { TeamMembership } from "../../types/teams";
import { usePlayerWins } from "./usePlayerWins";
import type { Match, Player, Team, TournamentSettings } from "../../types/domain";
import { participations } from "../../domain/profiles/participations";
import { historySources, teamRoster } from "../../domain/teams/teamHistory";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { TeamProfile } from "../teams/TeamProfile";
import { LegacyPlayerLinkPanel } from "./LegacyPlayerLinkPanel";

type Props = {
  teams: Team[];
  editions: TournamentSettings[];
  players: Player[];
  matches: Match[];
  activeId: string | null;
  ready: boolean;
};

export function ProfilePage({ teams, editions, players, activeId, matches, ready }: Props) {
  const { user, profile } = useAuth();
  const uid = user?.uid;
  const [memberships, setMemberships] = useState<TeamMembership[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    setMemberships(null);
    setFailed(false);
    return subscribeUserMemberships(uid, setMemberships, () => setFailed(true));
  }, [uid, attempt]);

  const legacyId = profile?.linkedLegacyPlayerId;
  const rows = useMemo(() => uid ? participations({
    uid, legacyId, teams, editions, activeId, players, memberships: memberships ?? []
  }) : [], [uid, legacyId, teams, editions, activeId, players, memberships]);
  const sources = useMemo(() => historySources(editions, teams, activeId ?? ""), [editions, teams, activeId]);
  const current = rows.find(row => row.key === selected);
  const linked = players.find(p => p.id === legacyId);
  const wins = usePlayerWins(rows, activeId, matches, uid, legacyId, ready && !!memberships);
  if (!profile) return null;
  const stats = profile.stats ?? { matchesWon: 0, cupsHit: 0, cupsDefended: 0 };
  const loading = !ready || !memberships;

  return (
    <>
      <section className="glass-card player-profile">
        <div className="profile-hero">
          <PlayerAvatar imageUrl={profile.profileImageUrl} label={profile.displayName} />
          <div>
            <h2>{profile.username || profile.displayName}</h2>
            <p>{profile.participationType === "player" ? "Giocatore" : "Visitatore"}</p>
          </div>
        </div>
        <h3>Statistiche personali</h3>
        <div className="stats-grid profile-stats">
          <div className="stat-box"><strong>{wins.total ?? "—"}</strong><span>Partite vinte</span></div>
          <div className="stat-box"><strong>{stats.cupsHit}</strong><span>Bicchieri centrati</span></div>
          <div className="stat-box"><strong>{stats.cupsDefended}</strong><span>Bicchieri difesi</span></div>
        </div>
        <p className="profile-note">Le vittorie includono tutte le edizioni. I bicchieri sono conteggiati solo dove sono disponibili le statistiche individuali.</p>
        {wins.failed && (
          <div role="alert">
            <p>Non è stato possibile recuperare tutte le vittorie.</p>
            <button type="button" className="btn-ghost" onClick={wins.retry}>Riprova</button>
          </div>
        )}
        <h3>Squadre e compagni</h3>
        {failed ? (
          <div role="alert">
            <p>Alcune iscrizioni potrebbero mancare.</p>
            <button type="button" className="btn-ghost" onClick={() => setAttempt(n => n + 1)}>Riprova</button>
          </div>
        ) : loading ? <p role="status">Caricamento delle partecipazioni…</p>
          : !rows.length && <p>Nessuna partecipazione trovata per questo profilo.</p>}
        {rows.map(row => (
          <article className="profile-entry" key={row.key}>
            <div className="profile-edition">
              <strong>{row.edition}</strong>
              {wins.byTeam.has(row.key) && (
                <span className="status-capsule highlight">
                  {wins.byTeam.get(row.key)} {wins.byTeam.get(row.key) === 1 ? "vittoria" : "vittorie"}
                </span>
              )}
              {row.active && <span className="status-capsule success">Attiva</span>}
            </div>
            {row.team && (row.active || row.archived) ? (
              <button type="button" className="team-profile-link" aria-haspopup="dialog" onClick={() => setSelected(row.key)}>
                <span>{row.teamName}</span><span aria-hidden="true">›</span>
              </button>
            ) : <strong>{row.teamName}</strong>}
            <p>{row.teammates.length ? "Con " + row.teammates.join(", ")
              : row.active && row.team?.status === "recruiting" ? "In attesa di un compagno" : "Compagno non disponibile"}</p>
          </article>
        ))}
      </section>
      {current?.team && (
        <TeamProfile key={current.key} competitionId={current.editionId} team={current.team}
          members={teamRoster(current.team)} sources={sources} archivedEdition={current.archived ? current.edition : undefined}
          backLabel="Torna al profilo" onClose={() => setSelected(null)} />
      )}
      <LegacyPlayerLinkPanel player={linked} />
    </>
  );
}
