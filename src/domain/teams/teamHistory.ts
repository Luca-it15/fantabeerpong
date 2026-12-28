import type { Match, Team, TournamentSettings } from "../../types/domain";

export interface HistorySource {
  editionId: string;
  edition: string;
  team: Team;
}

export type HistoryChoice = { editionId: string; sourceId: string };

export function historySources(editions: TournamentSettings[], teams: Team[], activeId: string) {
  const index = new Map(teams.map(team => [team.id, team]));
  return editions.filter(e => e.id !== activeId && e.competitionStage === "completed" && e.archivedAt)
    .sort((a, b) => b.name.localeCompare(a.name, "it", { numeric: true }))
    .flatMap(e => e.teamIds.flatMap(id => {
      // Early editions stored the reference only in the competition roster.
      const team = index.get(id);
      return team && team.status !== "excluded" ? [{ team, edition: e.name, editionId: e.id }] : [];
    }));
}

function searchKey(value: string) {
  return value.normalize("NFD").toLocaleLowerCase("it").replace(/[^\p{L}\p{N}]+/gu, "");
}

export function suggestTeams(sources: HistorySource[], input: string) {
  const key = searchKey(input);
  if (key.length < 2) return [];
  return sources.map(source => {
    const name = searchKey(source.team.name);
    const rank = name === key ? 0 : name.startsWith(key) ? 1 : name.includes(key) ? 2
      : name.length >= 4 && key.includes(name) ? 3 : 4;
    return { source, rank };
  }).filter(item => item.rank < 4).sort((a, b) => a.rank - b.rank).map(item => item.source);
}

export function teamRoster(team: Team) {
  return team.memberSnapshots?.map(p => p.displayName).join(" · ")
    || team.formerMemberSnapshots?.map(p => p.displayName).join(" · ")
    || team.playerSummaries.map(p => p.label || p.fullName).join(" · ");
}

type Result = Pick<Match, "homeTeamId" | "awayTeamId" | "status" | "stage" | "winnerTeamId" | "homeScore" | "awayScore">;

export function teamRecord(teamId: string, matches: Result[]) {
  let wins = 0, losses = 0, draws = 0;
  for (const m of matches) {
    if (m.status !== "completed" || m.stage === "shotout" || !m.homeTeamId || !m.awayTeamId) continue;
    if (teamId !== m.homeTeamId && teamId !== m.awayTeamId) continue;
    if (m.winnerTeamId === teamId) wins++;
    else if (m.winnerTeamId === m.homeTeamId || m.winnerTeamId === m.awayTeamId) losses++;
    else if (m.homeScore != null && m.homeScore === m.awayScore) draws++;
  }
  return { wins, losses, draws, played: wins + losses + draws };
}

export interface HistoryRequest extends HistoryChoice {
  teamId: string;
  requesterId: string;
  status: "pending" | "approved" | "rejected";
  stats?: ReturnType<typeof teamRecord> & { placement: number | null };
}
