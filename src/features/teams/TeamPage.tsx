import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import {
  subscribeMyPendingRequests,
  subscribeTeam,
  teamCommands
} from "../../services/teamService";
import { uploadImage } from "../../services/imageService";
import type { PlayerTeam, TeamJoinRequest } from "../../types/teams";

import type { Team } from "../../types/domain";
import { RegistrationBadge, RegistrationList } from "./RegistrationList";

type TeamPageProps = {
  teams: Team[];
  inviteId: string | null;
  ownedRequests: TeamJoinRequest[];
  competitionId: string | null;
};

export function TeamPage({ competitionId, teams, inviteId, ownedRequests }: TeamPageProps) {
  const { user, profile } = useAuth();
  const [team, setTeam] = useState<PlayerTeam | null>(null);
  const [myRequests, setMyRequests] = useState<TeamJoinRequest[]>([]);
  const [name, setName] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeTeam(profile?.activeTeamId ?? null, setTeam), [profile?.activeTeamId]);
  useEffect(() => user ? subscribeMyPendingRequests(user.uid, competitionId, setMyRequests) : undefined, [competitionId, user]);

  if (!user || !profile) return null;
  const userId = user.uid;
  if (profile.participationType !== "player") {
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
    <RegistrationList teams={teams} competitionId={activeCompetitionId} inviteId={inviteId}
      actions={(item) => !profile.activeTeamId && item.status === "recruiting" && (
        <button className="btn-primary" type="button" disabled={Boolean(busy || myRequests.length)}
          onClick={() => void run("join", () => teamCommands.requestJoin(activeCompetitionId, item.id), "Richiesta inviata al proprietario.")}>
          Richiedi ingresso
        </button>
      )} />
  );

  function createTeam(event: FormEvent) {
    event.preventDefault();
    void run("create", async () => {
      const imageUrl = image ? await uploadImage(`teams/pending-${userId}/logo`, image) : null;
      await teamCommands.create(activeCompetitionId, name, imageUrl);
      setName(""); setImage(null); setCreating(false);
    }, "Squadra creata. Ora puoi accettare un compagno.");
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
              ? "Quota confermata. Il posto è riservato."
              : "Versa la quota agli organizzatori. Ricevuto il pagamento, confermeranno l’iscrizione qui."}
            {team.status === "recruiting" && " Per il sorteggio serve anche il secondo giocatore."}
          </p>
          <div className="team-members">
            {team.memberSnapshots.map((member) => <div className="team-member-card" key={member.userId || member.legacyPlayerId}><strong>{member.displayName}</strong>{member.userId === team.ownerId ? <span>Proprietario</span> : null}</div>)}
          </div>
          {isOwner && team.status === "recruiting" && (
            <div className="registration-actions top-gap">
              <a className="btn-primary" target="_blank" rel="noreferrer" href={whatsapp}>Invita su WhatsApp</a>
              <button type="button" className="btn-ghost" onClick={() => void run("copy",
                () => navigator.clipboard.writeText(invite.href), "Link copiato.")}>Copia link</button>
            </div>
          )}
          <div className="team-actions">
            <button className="btn-danger" disabled={busy === "leave"} onClick={() => {
              if (window.confirm(isOwner && team.memberIds.length === 2 ? "La proprietà passerà al tuo compagno. Vuoi uscire?" : "Vuoi uscire dalla squadra?")) {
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
            <div className="glass-card-header"><h2>Richieste di ingresso</h2><p>Accetta una sola persona per completare la squadra</p></div>
            <div className="competition-list">
              {ownedRequests.filter((request) => request.teamId === team.id).map((request) => (
                <div className="competition-list-row" key={request.id}>
                  <strong>{request.requesterSnapshot?.displayName || request.requesterId}</strong>
                  <div className="team-actions">
                    <button disabled={Boolean(busy)} className="btn-primary" onClick={() => void run(`accept-${request.id}`, () => teamCommands.resolveRequest(request.id, true), "Richiesta accettata.")} type="button">Accetta</button>
                    <button disabled={Boolean(busy)} className="btn-ghost" onClick={() => void run(`reject-${request.id}`, () => teamCommands.resolveRequest(request.id, false), "Richiesta rifiutata.")} type="button">Rifiuta</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {directory}
      </div>
    );
  }

  return (
    <div className="team-page">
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
      {!myRequests.length && !profile.activeTeamId && !creating && (
        <button className="btn-primary" type="button" onClick={() => setCreating(true)}>+ Crea la tua squadra</button>
      )}
      {creating && !myRequests.length && (
        <form className="glass-card grid-form" onSubmit={createTeam}>
          <div className="glass-card-header"><h2>Crea una squadra</h2><p>Giochi tu, {profile.username || profile.displayName}. Puoi invitare il compagno anche dopo il pagamento.</p></div>
          <div className="form-group"><label htmlFor="team-name">Nome squadra</label><input id="team-name" minLength={3} maxLength={40} required value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="form-group"><label htmlFor="team-image">Logo facoltativo</label><input id="team-image" accept="image/jpeg,image/png,image/webp" type="file" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></div>
          <div className="registration-actions">
            <button className="btn-primary" disabled={Boolean(busy)} type="submit">Registra squadra</button>
            <button className="btn-ghost" disabled={Boolean(busy)} type="button"
              onClick={() => { setCreating(false); setImage(null); }}>Annulla</button>
          </div>
        </form>
      )}
      {directory}
    </div>
  );
}
