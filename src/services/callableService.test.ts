import { describe, expect, it } from "vitest";
import { getCallableErrorMessage } from "./callableService";

describe("getCallableErrorMessage", () => {
  it("maps app errors from callable details", () => {
    expect(getCallableErrorMessage({ details: { appCode: "team/full" }, message: "internal" })).toBe("La squadra non ha piu posti disponibili.");
  });

  it("explains missing or undeployed callable functions", () => {
    expect(getCallableErrorMessage({ code: "functions/not-found", message: "not-found" })).toContain("non risulta deployata");
  });

  it("explains internal callable errors without leaking Firebase internals", () => {
    expect(getCallableErrorMessage({ code: "functions/internal", message: "internal" })).toContain("controlla i log delle Cloud Functions");
  });

  it.each([
    ["match/proposal-already-pending", "Esiste gia una proposta in attesa per questa partita."],
    ["match/opponent-required", "Solo un giocatore della squadra avversaria puo approvare o rifiutare."],
    ["match/already-official", "Il risultato e gia ufficiale."],
    ["match/unassigned-team", "La partita non ha ancora entrambe le squadre assegnate."],
    ["match/invalid-rejection-reason", "La motivazione deve contenere da 3 a 500 caratteri."],
    ["match/team-membership-required", "Devi appartenere a una delle squadre della partita."],
    ["match/proposal-resolved", "La proposta e gia stata risolta."],
    ["match/invalid-score", "Inserisci un punteggio valido."],
    ["match/tied-score", "Il risultato non puo terminare in parita."],
    ["match/invalid-winner", "Seleziona una squadra vincente valida."],
    ["match/winner-score-mismatch", "La squadra vincente deve avere il punteggio maggiore."],
    ["match/invalid-id", "Identificativo della partita non valido."],
    ["match/invalid-correction-reason", "La motivazione della correzione non e valida."],
    ["match/not-found", "Partita non trovata."]
  ])("maps %s to a concise message", (appCode, expected) => {
    expect(getCallableErrorMessage({ details: { appCode }, message: "internal" })).toBe(expected);
  });
});
