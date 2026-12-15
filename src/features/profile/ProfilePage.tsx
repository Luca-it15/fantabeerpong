import { useEffect, useState } from "react";
import { useAuth } from "../../lib/auth";
import { subscribeUserMemberships } from "../../services/profileService";
import type { TeamMembership } from "../../types/teams";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import { LegacyPlayerLinkPanel } from "./LegacyPlayerLinkPanel";

export function ProfilePage() {
  const { user, profile } = useAuth();
  const [memberships, setMemberships] = useState<TeamMembership[]>([]);

  useEffect(() => {
    if (!user) return;
    return subscribeUserMemberships(user.uid, setMemberships);
  }, [user]);

  if (!profile) return null;
  const stats = profile.stats ?? { matchesWon: 0, cupsHit: 0, cupsDefended: 0 };

  return (
    <>
    <div className="glass-card">
      <div className="profile-hero">
        <PlayerAvatar imageUrl={profile.profileImageUrl} label={profile.displayName} />
        <div>
          <p className="eyebrow">Profilo</p>
          <h2>{profile.username || profile.displayName}</h2>
          <p>{profile.participationType === "player" ? "Giocatore" : "Visitatore"}</p>
        </div>
      </div>

      <div className="stats-grid profile-stats">
        <div className="stat-box"><span>Partite vinte</span><strong>{stats.matchesWon}</strong></div>
        <div className="stat-box"><span>Bicchieri centrati</span><strong>{stats.cupsHit}</strong></div>
        <div className="stat-box"><span>Bicchieri difesi</span><strong>{stats.cupsDefended}</strong></div>
      </div>

      <div className="profile-history">
        <h3>Squadre e compagni</h3>
        {memberships.length === 0 ? (
          <p className="empty-copy">Non hai ancora partecipato a una squadra.</p>
        ) : (
          <div className="competition-list">
            {memberships.map((membership) => (
              <div className="competition-list-row" key={membership.id}>
                <div>
                  <strong>{membership.teamName || membership.teamId}</strong>
                  <p>
                    {(membership.teammateSnapshots?.length ?? 0) > 0
                      ? `Compagni: ${membership.teammateSnapshots!.map((teammate) => teammate.displayName).join(", ")}`
                      : membership.teammateIds.length > 0
                        ? `Compagni: ${membership.teammateIds.join(", ")}`
                      : "Nessun compagno registrato"}
                  </p>
                </div>
                <span className={`status-capsule ${membership.endedAt ? "" : "success"}`}>
                  {membership.endedAt ? "Conclusa" : "Attiva"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
    <LegacyPlayerLinkPanel />
    </>
  );
}
