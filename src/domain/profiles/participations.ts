import type { Player, Team, TournamentSettings } from "../../types/domain";
import type { TeamMembership } from "../../types/teams";
import { userBelongsToTeam } from "../matches/myMatches";

type Input = {
  uid: string;
  legacyId?: string | null;
  activeId: string | null;
  teams: Team[];
  editions: TournamentSettings[];
  players: Player[];
  memberships: TeamMembership[];
};

export function participations({ uid, legacyId, activeId, teams, editions, players, memberships }: Input) {
  const identities = new Set([uid, legacyId].filter(Boolean));
  const names = new Map(players.map(p => [p.id, p.fullName || p.nickname]));
  const byTeam = new Map(teams.map(t => [t.id, t]));
  const byEdition = new Map(editions.map(e => [e.id, e]));
  const rosters = new Map<string, Set<string>>();
  for (const edition of editions) {
    for (const id of edition.teamIds) {
      const entries = rosters.get(id) ?? new Set<string>();
      entries.add(edition.id);
      rosters.set(id, entries);
    }
  }

  function entry(editionId: string, teamId: string, membership?: TeamMembership) {
    const team = byTeam.get(teamId);
    const edition = byEdition.get(editionId);
    const active = editionId === activeId && !edition?.archivedAt && edition?.competitionStage !== "completed"
      && !!team && team.status !== "archived" && team.status !== "excluded" && !membership?.endedAt;
    const mates = new Set<string>();
    function add(id: string | null, label?: string | null) {
      if (id && identities.has(id)) return;
      const name = label || (id && names.get(id));
      if (name && name !== id) mates.add(name);
    }
    const saved = membership?.teammateSnapshots;
    const members = team?.memberSnapshots?.length ? team.memberSnapshots : team?.formerMemberSnapshots;
    // A replacement teammate must not be shown for a player who left earlier.
    const snapshots = membership?.endedAt && saved?.length ? saved : members;
    for (const m of snapshots ?? []) {
      if (!identities.has(m.userId) && !identities.has(m.legacyPlayerId)) add(m.userId || m.legacyPlayerId, m.displayName);
    }
    if (!mates.size && !membership?.endedAt) {
      team?.playerSummaries.forEach((p, index) => {
        if (!identities.has(team.playerIds[index])) add(p.id, p.label || p.fullName);
      });
    }
    if (!mates.size && (!active || !team?.memberIds?.length)) {
      for (const m of saved ?? []) add(m.userId || m.legacyPlayerId, m.displayName);
      if (!mates.size) for (const id of membership?.teammateIds ?? []) add(id);
    }
    return {
      key: JSON.stringify([editionId, teamId]), editionId, teamId, team, membership, active,
      edition: edition?.name || "Edizione precedente",
      teamName: team?.name || membership?.teamName || "Squadra non disponibile",
      teammates: [...mates],
      archived: !!edition?.archivedAt || edition?.competitionStage === "completed"
    };
  }

  const rows = new Map<string, ReturnType<typeof entry>>();
  for (const team of teams) {
    const former = team.formerMemberIds?.some(id => identities.has(id))
      || team.formerMemberSnapshots?.some(m => identities.has(m.userId) || identities.has(m.legacyPlayerId));
    if (team.ownerId !== uid && !former && !userBelongsToTeam(uid, legacyId, team)) continue;
    const editionIds = team.competitionId ? [team.competitionId] : rosters.get(team.id) ?? [];
    for (const id of editionIds) {
      const row = entry(id, team.id);
      rows.set(row.key, row);
    }
  }
  for (const membership of memberships) {
    if (membership.userId !== uid) continue;
    const row = entry(membership.competitionId, membership.teamId, membership);
    rows.set(row.key, row);
  }
  return [...rows.values()].sort((a, b) => Number(b.active) - Number(a.active)
    || b.edition.localeCompare(a.edition, "it", { numeric: true }));
}
