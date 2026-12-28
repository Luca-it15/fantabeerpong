import { describe, expect, it } from "vitest";
import { getDefaultSettings } from "./groups";
import { advanceTournamentSimulation, createTournamentPreview, startTournamentSimulation } from "./simulation";
import { qualificationSeeds, shootoutBracket, shootoutRanking, type Attempts } from "./shootout";

const settings = { ...getDefaultSettings(), format: "knockout" as const, doubleShootout: true };
const preview = createTournamentPreview(settings, 32);
const teams = preview.teams;
const attempts: Attempts = Object.fromEntries(teams.map(({id},i) => [id, {first:31-i, second:0}]));

describe("doppio shootout", () => {
  it("ordina per somma e migliore, mantenendo i pari merito prima delle estrazioni", () => {
    const scores = [[5,5],[6,4],[4,6],[1,8],[6,5],[4,6]];
    const data = Object.fromEntries(scores.map(([first,second],i) => [teams[i].id, {first,second}]));
    const rows = shootoutRanking(teams.slice(0,6), data);
    expect(rows.map(r => teams.indexOf(r.team))).toEqual([4,1,2,5,0,3]);
    expect(rows.map(r => r.rank)).toEqual([1,2,2,2,5,6]);
  });

  it("richiede due risultati e assegna la stessa posizione prima del sorteggio", () => {
    expect(() => shootoutBracket(teams, {})).toThrow(/manche/);
    const tie = {...attempts, [teams[7].id]: attempts[teams[8].id]};
    const seeds = qualificationSeeds(teams, tie);
    expect(seeds[teams[7].id]).toEqual(seeds[teams[8].id]);
    expect(() => qualificationSeeds(teams, {})).toThrow(/manche/);
  });

  it("assegna tutti i playoff e i passaggi diretti agli ottavi", () => {
    const bracket = shootoutBracket(teams, attempts);
    expect(bracket.filter(m => m.status === "scheduled")).toHaveLength(23);
    const seeds = [1,8,4,5,6,3,7,2];
    for (const [i,seed] of seeds.entries()) {
      const match = bracket.find(m => m.roundOrder === 2 && m.pairOrder === i+1)!;
      expect(match.homeTeamId).toBe(teams[seed-1].id);
      expect(match.awayTeamId).toBeNull();
      const playoff = bracket.find(m => m.nextMatchId === match.id && m.nextSlot === "away")!;
      expect([playoff.homeTeamId,playoff.awayTeamId]).toEqual([teams[16-seed].id,teams[15+seed].id]);
    }
  });

  it.each([30, 31, 32])("simula %i squadre con parità multiple fino alla finale", count => {
    const preview = createTournamentPreview(settings, count);
    let state = startTournamentSimulation(preview);
    for (const label of ["Shootout · Manche 1","Shootout · Manche 2","Playoff","Ottavi di finale","Quarti di finale","Semifinali","Finale"]) {
      state = advanceTournamentSimulation(preview, settings, state, () => 0.3)!;
      expect(state.lastPhase?.stageLabel).toBe(label);
      if (label === "Playoff") {
        expect(state.bracket.filter(m => m.status === "completed")).toHaveLength(8);
        const round = state.bracket.filter(m => m.roundOrder === 2);
        expect(new Set(round.flatMap(m => [m.homeTeamId, m.awayTeamId])).size).toBe(16);
      }
    }
    expect(state.champion).toBeTruthy();
    expect(advanceTournamentSimulation(preview,settings,state)).toBeNull();
  });
});
