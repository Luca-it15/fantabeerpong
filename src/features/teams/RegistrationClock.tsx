import { useEffect, useState } from "react";
import { endOfItalianDay, italianDay, remainingTime } from "../../domain/teams/registrationDeadline";
import { saveRegistrationDeadline } from "../../services/tournamentService";

export function RegistrationClock({ deadline }: { deadline: string }) {
  const [now, setNow] = useState(Date.now);
  const end = Date.parse(deadline);
  useEffect(() => {
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      if (time < end) timer = window.setTimeout(tick, (end - time) % 1000 || 1000);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [end]);
  const closed = now >= end;
  return <div className="registration-clock">
    <div><strong>{closed ? "Iscrizioni chiuse" : "Chiusura iscrizioni"}</strong>
      <small>{new Date(end).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", dateStyle: "long" })} · 00:00 (Roma)</small>
    </div>
    {!closed && <strong role="timer">{remainingTime(end - now)}</strong>}
  </div>;
}

export function DeadlineSettings({ id, name, deadline }: { id: string; name: string; deadline?: string }) {
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = date || italianDay(deadline ? Date.parse(deadline) - 1 : Date.now());
  async function save(end: number | null) {
    if (end !== null && end <= Date.now()) {
      setMessage("Scegli oggi o una data futura.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await saveRegistrationDeadline(id, end);
      setDate("");
      setMessage(end ? "Scadenza salvata." : "Iscrizioni aperte senza scadenza.");
    } catch {
      setMessage("Salvataggio non riuscito. Riprova.");
    } finally {
      setBusy(false);
    }
  }
  return <form className="glass-card grid-form full-span-card" onSubmit={event => {
    event.preventDefault();
    void save(endOfItalianDay(selected));
  }}>
    <div className="glass-card-header"><h2>Countdown iscrizioni</h2><p>{name}</p></div>
    {deadline ? <RegistrationClock deadline={deadline} /> : <p>Nessuna chiusura programmata.</p>}
    <div className="form-group">
      <label htmlFor="last-day">Ultimo giorno per iscriversi</label>
      <input id="last-day" type="date" required min={italianDay()} value={selected}
        onChange={event => setDate(event.target.value)} />
      <small>Alla mezzanotte di fine giornata (ora italiana) si bloccano nuove squadre, richieste e accettazioni.</small>
    </div>
    <div className="team-actions">
      <button className="btn-primary" disabled={busy}>Salva scadenza</button>
      {deadline && <button className="btn-ghost" type="button" disabled={busy}
        onClick={() => void save(null)}>Apri senza scadenza</button>}
    </div>
    {message && <p role="status">{message}</p>}
  </form>;
}
