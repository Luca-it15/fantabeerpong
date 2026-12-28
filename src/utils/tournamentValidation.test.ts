import { describe, expect, it } from "vitest";
import { getDefaultSettings, validateCompetitionConfiguration, validateTournamentSettings } from "./tournament";

function buildSettings() {
  return {
    ...getDefaultSettings(),
    name: "11a edizione",
    competitionStartAt: "2026-07-01T18:00:00.000Z",
    competitionEndAt: "2026-07-02T02:00:00.000Z",
    fantasyLockAt: "2026-07-01T18:00:00.000Z"
  };
}

describe("competition validation phases", () => {
  it("rejects a non-integer table count", () => {
    expect(validateCompetitionConfiguration({ ...buildSettings(), tableCount: 1.5 })).toBe(
      "Il numero di tavoli deve essere un numero intero."
    );
  });

  it("rejects a table count lower than one", () => {
    expect(validateCompetitionConfiguration({ ...buildSettings(), tableCount: 0 })).toBe(
      "Il numero di tavoli deve essere almeno 1."
    );
  });

  it("allows saving setup before player-created teams are complete", () => {
    expect(validateCompetitionConfiguration(buildSettings())).toBeNull();
  });

  it("still requires enough teams before schedule generation", () => {
    expect(validateTournamentSettings(buildSettings(), 0)).toContain("almeno due squadre");
  });

  it("accepts 20, 30, 31 or 32 teams for the Champions league phase", () => {
    expect(validateTournamentSettings(buildSettings(), 16)).toContain("20, 30, 31 o 32 squadre");
    expect(validateTournamentSettings(buildSettings(), 30)).toBeNull();
    expect(validateTournamentSettings(buildSettings(), 31)).toBeNull();
    expect(validateTournamentSettings(buildSettings(), 32)).toBeNull();
    expect(validateTournamentSettings(buildSettings(), 20)).toBeNull();
  });

  it("rejects formats other than single-leg matches", () => {
    expect(validateTournamentSettings({ ...buildSettings(), matchMode: "double" }, 20)).toContain("partite secche");
  });
});
