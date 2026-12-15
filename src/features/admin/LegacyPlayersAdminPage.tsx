import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from "react";
import { PlayerAvatar } from "../../components/common/PlayerAvatar";
import type { Player } from "../../types/domain";
import { buildPlayerLabel } from "../../utils/text";

type PlayerFormState = {
  firstName: string;
  lastName: string;
  nickname: string;
  profileImageUrl: string;
};

export function LegacyPlayersAdminPage(props: {
  playerForm: PlayerFormState;
  setPlayerForm: Dispatch<SetStateAction<PlayerFormState>>;
  handlePlayerImageChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleSavePlayer: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  players: Player[];
  deletePlayerAction: (playerId: string) => Promise<void>;
  busyAction: string | null;
}) {
  const { playerForm, setPlayerForm, handlePlayerImageChange, handleSavePlayer, players, deletePlayerAction, busyAction } = props;
  return (
    <div className="admin-section fade-in">
      <h3 className="admin-section-title">Anagrafica Giocatori</h3>
      <div className="grid-form two-cols admin-grid-top">
        <div className="admin-form-panel">
          <form className="admin-form-stack" onSubmit={(event) => void handleSavePlayer(event)}>
            <div className="form-group"><label>Nome</label><input required value={playerForm.firstName} onChange={(event) => setPlayerForm((current) => ({ ...current, firstName: event.target.value }))} /></div>
            <div className="form-group"><label>Cognome</label><input required value={playerForm.lastName} onChange={(event) => setPlayerForm((current) => ({ ...current, lastName: event.target.value }))} /></div>
            <div className="form-group"><label>Soprannome (opzionale)</label><input value={playerForm.nickname} onChange={(event) => setPlayerForm((current) => ({ ...current, nickname: event.target.value }))} /></div>
            <div className="form-group"><label>Foto Profilo</label><input accept="image/*" onChange={(event) => void handlePlayerImageChange(event)} type="file" /></div>
            {playerForm.profileImageUrl ? <div className="player-inline"><PlayerAvatar imageUrl={playerForm.profileImageUrl} label={playerForm.firstName || "G"} /><span>Immagine pronta</span></div> : null}
            <button className="btn-primary" disabled={busyAction === "save-player" || busyAction === "player-image"} type="submit">Aggiungi Giocatore</button>
          </form>
        </div>
        <div className="admin-scroll-list">
          {players.map((player) => (
            <div className="captain-row" key={player.id}>
              <div className="player-inline"><PlayerAvatar imageUrl={player.profileImageUrl} label={buildPlayerLabel(player)} /><div className="pick-info"><h4>{buildPlayerLabel(player)}</h4><p>{player.nickname ?? ""}</p></div></div>
              <button className="btn-danger" onClick={() => void deletePlayerAction(player.id)} type="button">Elimina</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
