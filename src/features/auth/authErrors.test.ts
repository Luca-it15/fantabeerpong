import { describe, expect, it } from "vitest";
import { getAuthErrorMessage } from "./authErrors";

describe("getAuthErrorMessage", () => {
  it("maps known Firebase errors to actionable Italian messages", () => {
    expect(getAuthErrorMessage({ code: "auth/email-already-in-use" })).toBe(
      "Questa email e gia registrata."
    );
    expect(getAuthErrorMessage({ code: "auth/requires-recent-login" })).toBe(
      "Per sicurezza, esci e accedi di nuovo prima di cambiare la password."
    );
    expect(getAuthErrorMessage({ code: "auth/user-not-found" })).toBe(
      "Se l'email è registrata riceverai un link per reimpostare la password."
    );
    expect(getAuthErrorMessage({ code: "auth/invalid-email" })).toBe(
      "Inserisci un indirizzo email valido."
    );
    expect(getAuthErrorMessage({ code: "auth/missing-email" })).toBe(
      "Inserisci l'email per ricevere il link di reset password."
    );
  });

  it("returns a safe fallback for unknown errors", () => {
    expect(getAuthErrorMessage(new Error("secret"))).toBe("Operazione non riuscita.");
  });
});
