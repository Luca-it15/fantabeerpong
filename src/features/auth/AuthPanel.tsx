import { useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import { getAuthErrorMessage } from "./authErrors";

type AuthMode = "login" | "register" | "reset";

export function AuthPanel() {
  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
    setMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      if (mode === "login") {
        await signIn(email, password);
      } else if (mode === "register") {
        await signUp(email, password, username.trim());
      } else {
        await resetPassword(email);
        setMessage("Se l'email è registrata riceverai un link per reimpostare la password.");
        setMode("login");
      }
    } catch (submissionError) {
      setError(getAuthErrorMessage(submissionError));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleAccess() {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (submissionError) {
      setError(getAuthErrorMessage(submissionError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-box">
      {mode !== "reset" ? (
        <div className="segmented-control">
          <button className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")} type="button">
            Accedi
          </button>
          <button className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")} type="button">
            Registrati
          </button>
        </div>
      ) : null}

      <form className="grid-form" onSubmit={handleSubmit}>
        {mode === "reset" ? (
          <div className="glass-card-header">
            <h2>Reset password</h2>
          </div>
        ) : null}

        {mode === "register" ? (
          <div className="form-group">
            <label htmlFor="register-username">Nome utente</label>
            <input
              id="register-username"
              autoComplete="username"
              maxLength={32}
              minLength={3}
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
        ) : null}

        <div className="form-group">
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" autoComplete="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>

        {mode !== "reset" ? (
          <div className="form-group">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={6}
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        ) : null}

        {error ? <div className="feedback-banner error">{error}</div> : null}
        {message ? <div className="feedback-banner success">{message}</div> : null}

        <button className="btn-primary" disabled={busy} type="submit">
          {busy ? "Attendi..." : mode === "login" ? "Entra" : mode === "register" ? "Crea account" : "Invia link reset"}
        </button>

        {mode === "login" ? (
          <button className="btn-ghost" disabled={busy} onClick={() => switchMode("reset")} type="button">
            Password dimenticata?
          </button>
        ) : null}

        {mode === "reset" ? (
          <button className="btn-ghost" disabled={busy} onClick={() => switchMode("login")} type="button">
            Torna al login
          </button>
        ) : (
          <button className="google-button" disabled={busy} onClick={() => void handleGoogleAccess()} type="button">
            <img src="/google-g.png" width="20" height="20" alt="" />
            Continua con Google
          </button>
        )}
      </form>
    </div>
  );
}
