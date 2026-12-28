import type { AppUser, UserRole } from "../../types/domain";

export function UsersAdminPage(props: {
  users: AppUser[];
  currentUserId?: string;
  busyAction: string | null;
  handleSetUserRole: (targetUser: AppUser, nextRole: UserRole) => Promise<void>;
}) {
  const { users, currentUserId, busyAction, handleSetUserRole } = props;
  return (
    <div className="admin-section fade-in">
      <h3 className="admin-section-title">Permessi e Ruoli</h3>
      <p className="admin-section-copy">Gli admin possono nominare altri admin o marker. I segnapunti (marker) possono inserire i risultati dal calendario. Il pannello admin resta riservato agli amministratori.</p>
      {users.length === 0 ? <div className="admin-locked"><p>Nessun utente sincronizzato.</p></div> : <div className="captain-order-list">
        {users.map((entry) => {
          const isCurrentUser = entry.uid === currentUserId;
          return <div className={`captain-row ${entry.role === "admin" ? "is-captain" : ""}`} key={entry.uid}><div className="pick-info"><h4>{entry.displayName || entry.email} {isCurrentUser && "(Tu)"}</h4><p>{entry.email} - Ruolo: <strong>{entry.role}</strong></p></div><div className="team-actions">
            {(["player", "marker", "admin"] as UserRole[]).map((role) => <button className={entry.role === role ? "btn-primary" : "btn-ghost"} disabled={busyAction === `role-${entry.uid}` || isCurrentUser} key={role} onClick={() => void handleSetUserRole(entry, role)} type="button">{role}</button>)}
          </div></div>;
        })}
      </div>}
    </div>
  );
}
