import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

const errorMessages: Record<string, string> = {
  "team/already-member": "Fai gia parte di una squadra.",
  "team/request-already-pending": "Hai gia una richiesta di ingresso pendente.",
  "team/full": "La squadra non ha piu posti disponibili.",
  "team/not-owner": "Solo il proprietario puo eseguire questa operazione.",
  "profile/must-leave-team": "Devi uscire dalla squadra attiva prima di diventare Visitatore.",
  "profile/must-cancel-team-request": "Annulla prima la richiesta di ingresso pendente.",
  "profile/invalid-legacy-player": "Giocatore non valido.",
  "profile/already-linked": "Il profilo e gia collegato.",
  "profile/link-request-pending": "Hai gia una richiesta in revisione.",
  "profile/legacy-already-linked": "Questo giocatore e gia collegato o non esiste.",
  "profile/not-found": "Profilo non trovato. Completa prima l'onboarding dell'account.",
  "match/home-hit-total-mismatch": "I bicchieri centrati della squadra di casa non coincidono con il risultato.",
  "match/away-hit-total-mismatch": "I bicchieri centrati della squadra ospite non coincidono con il risultato.",
  "match/proposal-already-pending": "Esiste gia una proposta in attesa per questa partita.",
  "match/opponent-required": "Solo un giocatore della squadra avversaria puo approvare o rifiutare.",
  "match/already-official": "Il risultato e gia ufficiale.",
  "match/unassigned-team": "La partita non ha ancora entrambe le squadre assegnate.",
  "match/invalid-rejection-reason": "La motivazione deve contenere da 3 a 500 caratteri.",
  "match/team-membership-required": "Devi appartenere a una delle squadre della partita.",
  "match/proposal-resolved": "La proposta e gia stata risolta.",
  "match/proposal-not-found": "Proposta non trovata.",
  "match/stale-proposal": "La proposta non appartiene piu alla partita corrente.",
  "match/team-inactive": "La squadra non e attiva nella competizione.",
  "match/shotout-not-proposable": "Gli shoutout non accettano proposte di risultato.",
  "match/score-role-required": "Solo admin e marker possono inserire direttamente un risultato.",
  "match/invalid-score": "Inserisci un punteggio valido.",
  "match/tied-score": "Il risultato non puo terminare in parita.",
  "match/invalid-winner": "Seleziona una squadra vincente valida.",
  "match/winner-score-mismatch": "La squadra vincente deve avere il punteggio maggiore.",
  "match/invalid-id": "Identificativo della partita non valido.",
  "match/invalid-correction-reason": "La motivazione della correzione non e valida.",
  "match/not-found": "Partita non trovata."
};

export function getCallableErrorMessage(error: unknown): string {
  const details =
    typeof error === "object" && error !== null && "details" in error
      ? error.details
      : null;
  const appCode =
    typeof details === "object" && details !== null && "appCode" in details
      ? String(details.appCode)
      : "";

  if (appCode && errorMessages[appCode]) {
    return errorMessages[appCode];
  }

  const firebaseCode =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";

  if (firebaseCode === "functions/not-found") {
    return "La Cloud Function richiesta non risulta deployata. Esegui il deploy delle functions e riprova.";
  }

  if (firebaseCode === "functions/internal") {
    return "Errore interno durante la richiesta: controlla i log delle Cloud Functions e verifica che le functions siano deployate in europe-west1.";
  }

  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }

  return "Operazione non riuscita.";
}

export async function callAppFunction<TInput, TOutput>(
  name: string,
  input: TInput
): Promise<TOutput> {
  try {
    const result = await httpsCallable<TInput, TOutput>(functions, name)(input);
    return result.data;
  } catch (error) {
    throw new Error(getCallableErrorMessage(error));
  }
}
