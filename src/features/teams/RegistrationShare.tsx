import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { announcement, type Registrations } from "../../services/registrationMessage";
import { registrationCard } from "../../services/registrationCard";
import { watchRegistrations } from "../../services/registrationService";
import "./registration.css";

const shareLabel = "Condividi su WhatsApp";

function ShareIcon() {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V2m-4 4 4-4 4 4M8 9H5.5A1.5 1.5 0 0 0 4 10.5v10A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-10A1.5 1.5 0 0 0 18.5 9H16" />
    </svg>
  );
}

function ShareHelp() {
  return (
    <details className="share-help">
      <summary><span aria-hidden="true">?</span>Come funziona</summary>
      <div>
        <p><strong>Solo testo.</strong> WhatsApp apre un messaggio già pronto con il nome della squadra, il motto se presente e il link alle iscrizioni.</p>
        <p><strong>Card e testo.</strong> Se il telefono lo permette, scegli WhatsApp dal menu di condivisione. Puoi anche scaricare la card e copiare il messaggio.</p>
        <p><strong>Chi lo riceve?</strong> Scegli tu il gruppo e confermi l’invio. Condividere è facoltativo e non cambia lo stato dell’iscrizione.</p>
        <p>Il totale include anche le squadre in formazione e quelle in attesa di conferma. Per far entrare un compagno usa «Invita su WhatsApp».</p>
      </div>
    </details>
  );
}

type Target = { competitionId: string; teamId?: string };

function Dialog({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(<dialog className="registration-share" aria-labelledby="share-title" ref={ref} onCancel={close}>
    <button className="share-close" aria-label="Chiudi" onClick={close}>×</button>
    {children}
    <button className="btn-ghost" onClick={close}>Continua sul sito</button>
  </dialog>,document.body);
}

export function SharedDirectory({ competitionId, closed }: { competitionId: string; closed: boolean }) {
  const [data,setData] = useState<Registrations | null>();
  const [open,setOpen] = useState(location.hash === "#iscrizioni");
  useEffect(() => {
    const change = () => setOpen(location.hash === "#iscrizioni");
    window.addEventListener("hashchange",change);
    return () => window.removeEventListener("hashchange",change);
  },[]);
  useEffect(() => {
    if (!open) return;
    setData(undefined);
    return watchRegistrations(competitionId,undefined,setData,() => setData(null));
  },[open,competitionId]);
  if (!open) return null;
  return <Dialog close={() => {
    history.replaceState(history.state,"",location.pathname + location.search);
    setOpen(false);
  }}>
    <p className="eyebrow">{data?.edition}</p>
    <h2 id="share-title">{data?.total ?? "Squadre iscritte"}</h2>
    {data ? <ol>{data.list.map(team => <li key={team.id}>{team.name}</li>)}</ol> :
      <p role="status">{data === null ? "Elenco non disponibile." : "Aggiorno le iscrizioni…"}</p>}
    {data && <p>{closed ? "Iscrizioni chiuse." : "Per iscriverti accedi e apri La mia squadra."}</p>}
  </Dialog>;
}

export function RegistrationSuccess({competitionId,teamId,close}: Required<Target> & {close: () => void}) {
  return <SharePanel competitionId={competitionId} teamId={teamId} celebrating close={close} />;
}

export function ShareButton({ competitionId,teamId,label }: Target & {label?: string}) {
  const [open,setOpen] = useState(false);
  return <>
    {teamId && !label && <ShareHelp />}
    <button type="button" className="btn-primary challenge" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {teamId && <ShareIcon />}{label ?? (teamId ? shareLabel : "📢 Condividi aggiornamento iscrizioni")}
    </button>
    {open && <SharePanel competitionId={competitionId} teamId={teamId} close={() => setOpen(false)} />}
  </>;
}

function SharePanel({ competitionId, teamId, celebrating, close }: Target & { celebrating?: boolean; close: () => void }) {
  const [data,setData] = useState<Registrations>();
  const [ready,setReady] = useState(false);
  const [loading,setLoading] = useState(true);
  const [options,setOptions] = useState(!celebrating);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [preview,setCard] = useState<{ file: File; url: string; source: Registrations }>();
  const card = preview && preview.source === data ? preview : undefined;
  const [failed,setFailed] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);

  const [attempt,setAttempt] = useState(1);
  function prepare() {
    setLoading(true);
    setError("");
    setNotice("");
    setReady(false);
    setAttempt(n => n + 1);
  }
  useEffect(() => {
    if (!attempt) return;
    setLoading(true);
    const stop = watchRegistrations(competitionId,teamId,result => {
      setData(result);
      setError("");
      setReady(true);
      setLoading(false);
    }, () => {
      setReady(false);
      setData(undefined);
      setLoading(false);
      setError("Non riesco a verificare le iscrizioni. Controlla la connessione e riprova.");
    });
    const reset = () => {
      if (document.hidden) {
        setReady(false);
        setLoading(false);
        setAttempt(0);
      }
    };
    document.addEventListener("visibilitychange",reset);
    return () => { stop(); document.removeEventListener("visibilitychange",reset); };
  },[attempt,competitionId,teamId]);
  useEffect(() => {
    if (!data || !teamId) return;
    let active = true;
    let url = "";
    setFailed(false);
    setCard(undefined);
    registrationCard(data,teamId).then(file => {
      if (!active || !file) return;
      url = URL.createObjectURL(file);
      setCard({file,url,source:data});
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  },[data,teamId]);

  const message = data && announcement(data,teamId);
  const position = data?.list.findIndex(t => t.id === teamId) ?? -1;
  const team = data?.list[position];
  const payload = card && message ? { files:[card.file], text:message.text } : null;
  let supported = false;
  try { supported = !!payload && !!navigator.share && !!navigator.canShare?.(payload); } catch { /* Text only */ }

  async function share() {
    if (!payload) return;
    try {
      await navigator.share(payload);
      setAttempt(0);
      setReady(false);
      setNotice("Verifica in WhatsApp che siano presenti sia il testo sia la card.");
    } catch (reason) {
      setNotice(reason instanceof Error && reason.name === "AbortError" ? "Condivisione annullata." :
        "Condivisione non disponibile. Scarica la card e copia il messaggio.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message!.text);
      setNotice("Messaggio copiato.");
    } catch {
      text.current?.focus();
      text.current?.select();
      setNotice("Copia manualmente il testo selezionato.");
    }
  }
  return <Dialog close={close}>
    {celebrating && <div className="celebration" aria-hidden>{Array.from({length:36},(_,i) =>
      <i key={i} style={{left:(i*37%100)+"%", animationDelay:(i%9)*.11+"s"}} />)}</div>}
    <img width="74" src="/logo.png" alt="Fanta Beer Pong" />
    <p className="eyebrow">{data?.edition}</p>
    <h2 id="share-title">{celebrating ? "🎉 Squadra registrata!" : teamId ? shareLabel : "Aggiornamento iscrizioni"}</h2>
    {team && <>
      <strong className="challenge-name">{team.name}</strong>
      <p>{team.players}</p>
      {team.forming && <p>Squadra in formazione · invita il tuo compagno</p>}
      {team.pending && <p>Iscrizione in attesa di conferma</p>}
      {position >= 0 && data?.list.every(t => Number.isFinite(t.date)) && <p>Iscrizione n. {position+1}</p>}
    </>}
    {data && <div className="registration-count">
      <strong>🏆 {data.total}</strong>
    </div>}
    {teamId && <ShareHelp />}
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Aggiorno le iscrizioni…</p> : !ready ?
      <button className="btn-primary challenge" onClick={prepare}>{error ? "Riprova" : team ? <><ShareIcon />{shareLabel}</> : "Aggiorna elenco"}</button> :
      !options ? <button className="btn-primary challenge" onClick={() => setOptions(true)}><ShareIcon />{shareLabel}</button> :
      message && <>
        <a className="btn-primary challenge" href={message.href} target="_blank" rel="noopener noreferrer"
          onClick={() => setTimeout(() => { setReady(false); setAttempt(0); },0)}><ShareIcon />WhatsApp · solo testo</a>
        <small>Seleziona il gruppo del torneo e conferma in WhatsApp.</small>
        {message.shortened && <p>Il link WhatsApp usa un elenco abbreviato. Copia il messaggio per la lista completa.</p>}
        {supported && <button className="btn-primary challenge" onClick={share}><ShareIcon />Condividi card e testo</button>}
        <button className="btn-ghost" onClick={copy}>Copia messaggio</button>
        <textarea ref={text} readOnly aria-label="Messaggio WhatsApp" value={message.text} rows={4} />
      </>}
    <small role="status">{notice}</small>
    {team && (card ? <>
      <img className="challenge-preview" src={card.url} alt={"Card di " + team.name} />
      <a className="btn-ghost" download={card.file.name} href={card.url}>Scarica la card PNG</a>
    </> : <p>{failed ? "Card non disponibile. Puoi condividere il testo." : "Preparo la card…"}</p>)}
  </Dialog>;
}
