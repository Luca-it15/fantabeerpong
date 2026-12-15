import { describe, expect, it } from "vitest";
import type { Match } from "../../types/domain";
import { resolveTableAnnouncements } from "./tableAnnouncements";

function match(id: string, homeTeamName: string, awayTeamName: string): Match {
  return {
    id,
    stage: "group",
    stageLabel: "Blocco 1",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "Girone unico",
    homeTeamId: "home",
    awayTeamId: "away",
    homeTeamName,
    awayTeamName,
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    tableNumber: 1,
    tableOrder: 1,
    nextMatchId: null,
    nextSlot: null
  };
}

describe("resolveTableAnnouncements", () => {
  it("announces current live matches on the initial calendar load", () => {
    expect(resolveTableAnnouncements(
      { "4": "match-7" },
      {},
      [match("match-7", "Schiuma Libera", "I Senza Fondo")]
    )).toEqual({
      ready: true,
      announcements: [{
        id: "4-match-7",
        tableNumber: 4,
        homeTeamName: "Schiuma Libera",
        awayTeamName: "I Senza Fondo"
      }]
    });
  });

  it("waits for match details without consuming the new live assignment", () => {
    expect(resolveTableAnnouncements(
      { "1": "match-7" },
      { "1": "match-1" },
      []
    )).toEqual({
      ready: false,
      announcements: []
    });
  });

  it("announces a newly live match with its table and teams", () => {
    expect(resolveTableAnnouncements(
      { "1": "match-7", "2": "match-2" },
      { "1": "match-1", "2": "match-2" },
      [
        match("match-7", "Squadra C", "Squadra D"),
        match("match-2", "Squadra A", "Squadra B")
      ]
    )).toEqual({
      ready: true,
      announcements: [{
        id: "1-match-7",
        tableNumber: 1,
        homeTeamName: "Squadra C",
        awayTeamName: "Squadra D"
      }]
    });
  });
});
