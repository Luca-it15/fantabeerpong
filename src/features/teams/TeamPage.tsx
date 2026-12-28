import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import {
  subscribeMyPendingRequests,
  teamCommands
} from "../../services/teamService";
import { uploadImage } from "../../services/imageService";
import type { TeamJoinRequest } from "../../types/teams";

import type { Team } from "../../types/domain";
import { HistoryPicker, TeamHistory } from "./TeamHistory";
import type { HistoryChoice, HistorySource } from "../../domain/teams/teamHistory";
import { RegistrationBadge, RegistrationList } from "./RegistrationList";

import { MottoField } from "./MottoField";
import { RegistrationSuccess, ShareButton } from "./RegistrationShare";
import { isRegistration } from "../../domain/teams/teamRules";

type TeamPageProps = {
  closed: boolean;
  team: Team | undefined;
  teams: Team[];
  sources: HistorySource[];
  inviteId: string | null;
  ownedRequests: TeamJoinRequest[];
  competitionId: string | null;
};

export function TeamPage({ closed, competitionId, team, teams, sources, inviteId, ownedRequests }: TeamPageProps) {
  const { user, profile } = useAuth();
  const [myRequests, setMyRequests] = useState<TeamJoinRequest[] | null>(null);
  const [choices, setChoices] = useState<HistoryChoice[]>([]);
  const [registeredId, setRegisteredId] = useState<string | null>(null);
  const [draftMotto, setDraftMotto] = useState<string | null>(null);
  const [motto, setMotto] = useState("");
  const [name, setName] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [creating, setCreating] = useState(() => !team && !inviteId);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !competitionId || team) return;
    setMyRequests(null);
    return subscribeMyPendingRequests(uid, competitionId, setMyRequests, () => {
      setError("Non è stato possibile verificare le richieste di ingresso. Riapri la pagina per riprovare.");
    });
  }, [competitionId, uid, team]);

  if (!user || !profile) return null;
  const userId = user.uid;
  if (profile.participationType !== "player") {
    if (closed) return null;
    return <div className="glass-card admin-locked"><h2>La mia squadra</h2><p>Passa a Giocatore dalle Impostazioni per creare o cercare una squadra.</p></div>;
  }
  if (!competitionId) {
    return <div className="glass-card admin-locked"><h2>La mia squadra</h2><p>Non c'è una competizione attiva.</p></div>;
  }
  const activeCompetitionId = competitionId;

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key); setError(null); setMessage(null);
    try { await action(); setMessage(success); }
    catch (actionError) { setError(actionError instanceof Error ? actionError.message : "Operazione non riuscita."); }
    finally { setBusy(null); }
  }

  const directory = (
    <RegistrationList teams={teams} sources={sources} competitionId={activeCompetitionId} inviteId={inviteId}
      actions={(item) => !closed && !team && item.status === "recruiting" && (
        <button className="btn-primary" type="button" disabled={Boolean(busy || myRequests?.length)}
          onClick={() => void run("join", () => teamCommands.requestJoin(activeCompetitionId, item.id), "Richiesta inviata al proprietario.")}>
          Richiedi ingresso
        </button>
      )} />
  );

  function createTeam(event: FormEvent) {
    event.preventDefault();
    void run("create", async () => {
      const imageUrl = image ? await uploadImage(`teams/pending-${userId}/logo`, image) : null;
      const result = await teamCommands.create(activeCompetitionId, name, imageUrl, choices, motto);
      setRegisteredId(result.teamId);
      setMotto("");
      setChoices([]);
      setName(""); setImage(null); setCreating(false);
    }, "Squadra registrata. In attesa di conferma.");
  }

  if (team) {
    const isOwner = team.ownerId === userId;
    const invite = new URL(window.location.pathname, window.location.origin);
    invite.searchParams.set("invito", team.id);
    const whatsapp = "https://wa.me/?text=" + encodeURIComponent(`Entra in ${team.name} su Fantabeer Pong! ${invite.href}`);
    return (
      <div className="team-page">
        {message ? <div className="feedback-banner success">{message}</div> : null}
        {error ? <div className="feedback-banner error">{error}</div> : null}
        <div className="glass-card">
          <div className="team-identity">
            {team.imageUrl ? <img alt="" className="team-logo" src={team.imageUrl} /> : <div className="team-logo placeholder">{team.name.slice(0, 1)}</div>}
            <div>
              <p className="eyebrow">La mia squadra</p>
              <h2>{team.name}</h2>
              <RegistrationBadge team={team} />
            </div>
          </div>
          <p className="stage-note">
            {team.registrationStatus === "confirmed"
              ? "Gli organizzatori hanno ricevuto la quota di entrambi i giocatori. Il vostro posto è riservato."
              : "Per riservare il posto, versa la quota di entrambi i giocatori agli organizzatori del Beer Pong. Se avete già pagato, attendete la verifica degli organizzatori. Qui vedrete lo stato “Confermata”."}
            {team.status === "recruiting" && " Con l’iscrizione confermata puoi partecipare anche se il tuo compagno non si è ancora registrato."}
          </p>
          {registeredId === team.id && <RegistrationSuccess competitionId={activeCompetitionId}
            teamId={team.id} close={() => setRegisteredId(null)} />}
          {isRegistration(team, activeCompetitionId) &&
            <ShareButton key={team.id} competitionId={activeCompetitionId} teamId={team.id} />}
          {team.motto && <p>“{team.motto}”</p>}
          {isOwner && (draftMotto === null ?
            <button type="button" className="btn-ghost" onClick={() => setDraftMotto(team.motto ?? "")}>
              {team.motto ? "Modifica motto" : "Aggiungi motto"}
            </button> :
            <form onSubmit={event => {
              event.preventDefault();
              void run("motto", async () => {
                await teamCommands.setMotto(team.id, draftMotto);
                setDraftMotto(null);
              }, "Motto aggiornato.");
            }}>
              <MottoField value={draftMotto} onChange={setDraftMotto} />
              <div className="team-actions">
                <button className="btn-primary" disabled={!!busy}>Salva motto</button>
                <button type="button" className="btn-ghost" onClick={() => setDraftMotto(null)}>Annulla</button>
              </div>
            </form>)}

          <div className="team-members">
            {team.memberSnapshots?.map((member) => <div className="team-member-card" key={member.userId || member.legacyPlayerId}><strong>{member.displayName}</strong>{member.userId === team.ownerId ? <span>Proprietario</span> : null}</div>)}
          </div>
          {!closed && isOwner && team.status === "recruiting" && (
            <div className="registration-actions top-gap">
              <a className="btn-primary" target="_blank" rel="noreferrer" href={whatsapp}>Invita su WhatsApp</a>
              <button type="button" className="btn-ghost" onClick={() => void run("copy",
                () => navigator.clipboard.writeText(invite.href), "Link copiato.")}>Copia link</button>
            </div>
          )}
          <div className="team-actions">
            <button className="btn-danger" disabled={busy === "leave"} onClick={() => {
              if (window.confirm(isOwner && team.memberIds?.length === 2 ? "La proprietà passerà al tuo compagno. Vuoi uscire?" : "Vuoi uscire dalla squadra?")) {
                void run("leave", () => teamCommands.leave(), "Hai lasciato la squadra.");
              }
            }} type="button">Esci dalla squadra</button>
            {isOwner ? <button className="btn-ghost" onClick={() => {
              if (window.confirm(team.usedInCompetition ? "La squadra verrà archiviata mantenendo lo storico." : "La squadra verrà eliminata.")) {
                void run("delete", () => teamCommands.deleteOrArchive(team.id), "Squadra rimossa.");
              }
            }} type="button">{team.usedInCompetition ? "Archivia squadra" : "Elimina squadra"}</button> : null}
          </div>
        </div>

        {isOwner && ownedRequests.length > 0 ? (
          <div className="glass-card">
            <div className="glass-card-header"><h2>Richieste di ingresso</h2><p>{closed ? "Le richieste non possono più essere accettate." : "Accetta una sola persona per completare la squadra"}</p></div>
            <div className="competition-list">
              {ownedRequests.filter((request) => request.teamId === team.id).map((request) => (
                <div className="competition-list-row" key={request.id}>
                  <strong>{request.requesterSnapshot?.displayName || request.requesterId}</strong>
                  <div className="team-actions">
                    <button disabled={closed || Boolean(busy)} className="btn-primary" onClick={() => void run(`accept-${request.id}`, () => teamCommands.resolveRequest(request.id, true), "Richiesta accettata.")} type="button">Accetta</button>
                    <button disabled={Boolean(busy)} className="btn-ghost" onClick={() => void run(`reject-${request.id}`, () => teamCommands.resolveRequest(request.id, false), "Richiesta rifiutata.")} type="button">Rifiuta</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {sources.length > 0 && <TeamHistory key={team.id} id={activeCompetitionId} sources={sources} team={team} />}
        {directory}
      </div>
    );
  }

  if (!myRequests) {
    return error
      ? <div className="feedback-banner error" role="alert">{error}</div>
      : <p className="stage-note" role="status">Verifica delle richieste di ingresso…</p>;
  }
  return (
    <div className={!closed && creating && !myRequests.length ? "team-page is-creating" : "team-page"}>
      {message ? <div className="feedback-banner success">{message}</div> : null}
      {error ? <div className="feedback-banner error">{error}</div> : null}
      {myRequests.map((request) => (
        <div className="glass-card" key={request.id}>
          <h3>Richiesta in attesa · {teams.find((item) => item.id === request.teamId)?.name}</h3>
          <button className="btn-ghost" type="button" disabled={Boolean(busy)}
            onClick={() => void run("cancel", () => teamCommands.cancelRequest(request.id), "Richiesta annullata.")}>
            Annulla richiesta
          </button>
        </div>
      ))}
      {!closed && !myRequests.length && !creating && (
        <button className="btn-primary" type="button" onClick={() => setCreating(true)}>+ Crea la tua squadra</button>
      )}
      {!closed && creating && !myRequests.length && (
        <form className="glass-card grid-form" onSubmit={createTeam}>
          <div className="glass-card-header team-registration-intro">
            <h2>Crea una squadra</h2>
            <p>Puoi registrare la squadra da solo e invitare il tuo compagno in seguito.</p>
            <p>
              <strong>Come confermare il posto</strong><br />
              Versa la quota di entrambi i giocatori agli organizzatori del Beer Pong.
              Dopo il pagamento, gli organizzatori aggiorneranno lo stato della squadra da “In attesa di conferma” a “Confermata”.
            </p>
          </div>
          <div className="form-group"><label htmlFor="team-name">Nome squadra</label><input id="team-name" minLength={3} maxLength={40} required value={name} onChange={(event) => setName(event.target.value)} /></div>
          <MottoField value={motto} onChange={setMotto} />
          <HistoryPicker name={name} sources={sources} choices={choices} change={setChoices} />
          <div className="form-group"><label htmlFor="team-image">Logo facoltativo</label><input id="team-image" accept="image/jpeg,image/png,image/webp" type="file" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></div>
          <div className="registration-actions">
            <button className="btn-primary" disabled={Boolean(busy)} type="submit">Registra squadra</button>
            <button className="btn-ghost" disabled={Boolean(busy)} type="button"
              onClick={() => { setCreating(false); setImage(null); setChoices([]); setMotto(""); }}>Annulla</button>
          </div>
        </form>
      )}
      {directory}
    </div>
  );
}
