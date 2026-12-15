export function getAuthErrorMessage(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "Operazione non riuscita.";
  }

  switch (String(error.code)) {
    case "auth/configuration-not-found":
      return "Firebase Authentication non e configurato.";
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
      return "Email o password non valide.";
    case "auth/user-not-found":
      return "Se l'email è registrata riceverai un link per reimpostare la password.";
    case "auth/invalid-email":
      return "Inserisci un indirizzo email valido.";
    case "auth/missing-email":
      return "Inserisci l'email per ricevere il link di reset password.";
    case "auth/email-already-in-use":
      return "Questa email e gia registrata.";
    case "auth/weak-password":
      return "La password e troppo debole.";
    case "auth/network-request-failed":
      return "Errore di rete durante l'accesso a Firebase.";
    case "auth/unauthorized-domain":
      return "Questo dominio non e autorizzato in Firebase Authentication.";
    case "auth/operation-not-allowed":
      return "Il metodo di accesso selezionato non e attivo.";
    case "auth/requires-recent-login":
      return "Per sicurezza, esci e accedi di nuovo prima di cambiare la password.";
    default:
      return "Operazione non riuscita.";
  }
}
