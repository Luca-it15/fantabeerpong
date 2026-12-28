import { HallShare } from "./HallSharePanel";
import type {
  BeerPongPodiumEntry,
  FantasyPodiumEntry,
  HallOfFameSnapshot
} from "../../types/domain";

type HallOfFamePageProps = {
  snapshots: HallOfFameSnapshot[] | null;
  origin: string;
  sharedId?: string | null;
  failed: boolean;
  onRetry: () => void;
};

function placementLabel(placement: 1 | 2 | 3) {
  if (placement === 1) return "1° posto";
  if (placement === 2) return "2° posto";
  return "3° posto ex aequo";
}

function BeerPongPodiumRow({ entry }: { entry: BeerPongPodiumEntry }) {
  return (
    <article className={`hall-podium-row placement-${entry.placement}`}>
      <div className="hall-placement">{placementLabel(entry.placement)}</div>
      <div className="hall-team-image">
        {entry.team.imageUrl
          ? <img alt="" src={entry.team.imageUrl} />
          : <span>{entry.team.name.slice(0, 2).toUpperCase()}</span>}
      </div>
      <div className="hall-podium-copy">
        <h4>{entry.team.name}</h4>
        <p>
          {entry.team.players.length ? entry.team.players.map((player, index) => (
            <span className="hall-player" key={index}>{player.displayName}</span>
          )) : "Giocatori non disponibili"}
        </p>
      </div>
    </article>
  );
}

function FantasyPodiumRow({ entry }: { entry: FantasyPodiumEntry }) {
  return (
    <article className={`hall-podium-row placement-${entry.placement}`}>
      <div className="hall-placement">{placementLabel(entry.placement)}</div>
      <div className="hall-fantasy-score">{entry.points}</div>
      <div className="hall-podium-copy">
        <h4>{entry.displayName}</h4>
        <p>
          {entry.captainTeam
            ? `Capitano: ${entry.captainTeam.name}`
            : "Capitano non disponibile"}
        </p>
      </div>
    </article>
  );
}

export function HallOfFamePage({ snapshots, failed, onRetry, sharedId, origin }: HallOfFamePageProps) {
  const shared = snapshots?.find(item => item.id === sharedId);
  const editions = shared && snapshots ? [shared, ...snapshots.filter(item => item !== shared)] : snapshots;
  return (
    <div className="hall-of-fame-page fade-in">
      <section className="glass-card hall-hero">
        <p className="eyebrow">Edizioni concluse</p>
        <h2><span aria-hidden="true">🏆</span> Hall of Fame</h2>
        <p>Lo storico ufficiale dei podi Beer Pong e Fanta Beer Pong.</p>
      </section>

      {failed ? (
        <section className="glass-card hall-empty" role="alert">
          <h3>Impossibile aggiornare la Hall of Fame</h3>
          <p>Controlla la connessione e riprova.</p>
          <button type="button" className="btn-primary" onClick={onRetry}>Riprova</button>
        </section>
      ) : snapshots === null ? (
        <section className="glass-card hall-empty" role="status">Caricamento dei podi…</section>
      ) : snapshots.length === 0 ? (
        <section className="glass-card hall-empty">
          <h3>Nessuna edizione archiviata</h3>
          <p>La Hall of Fame verrà popolata alla conclusione di un'edizione.</p>
        </section>
      ) : null}

      {sharedId && snapshots?.length && !shared && !failed ? (
        <p role="status">Edizione condivisa non disponibile. Qui trovi le altre edizioni.</p>
      ) : null}
      {editions?.map((snapshot) => (
        <section className="glass-card hall-edition-card" key={snapshot.id}>
          <div className="glass-card-header hall-edition-header">
            <div>
              <p className="eyebrow">Edizione conclusa</p>
              <h2>{snapshot.competitionName || `${snapshot.editionNumber}ª edizione`}</h2>
            </div>
            <span className="status-capsule highlight">Edizione {snapshot.editionNumber}</span>
          </div>

          <div className="hall-podium-grid">
            <div className="hall-podium-panel">
              <div className="hall-panel-heading">
                <span className="hall-trophy">BP</span>
                <div>
                  <p className="eyebrow">Podio completo</p>
                  <h3>Beer Pong</h3>
                </div>
              </div>
              <div className="hall-podium-list">
                {snapshot.beerPongPodium.map((entry) => (
                  <BeerPongPodiumRow entry={entry} key={`${entry.placement}-${entry.team.id}`} />
                ))}
              </div>
            </div>

            <div className="hall-podium-panel">
              <div className="hall-panel-heading">
                <span className="hall-trophy">F</span>
                <div>
                  <p className="eyebrow">Classifica finale</p>
                  <h3>Fanta Beer Pong</h3>
                </div>
              </div>
              <div className="hall-podium-list">
                {snapshot.fantasyPodium.map((entry) => (
                  <FantasyPodiumRow entry={entry} key={`${entry.placement}-${entry.ownerId}`} />
                ))}
              </div>
            </div>
          </div>
          <HallShare edition={snapshot} origin={origin} />
        </section>
      ))}
    </div>
  );
}

