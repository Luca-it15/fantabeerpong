import { CHAMPIONS_TEAM_COUNTS, MAX_CHAMPIONS_ELIMINATIONS } from "../../domain/tournament/championsLeague";

export function ChampionsEliminationField({ value, onChange, disabled, automatic, teamCount }: {
  value?: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
  automatic?: number;
  teamCount: number;
}) {
  const known = CHAMPIONS_TEAM_COUNTS.includes(teamCount);
  const max = known ? teamCount - 2 : MAX_CHAMPIONS_ELIMINATIONS;
  const eliminated = value ?? automatic ?? (teamCount === 20 ? 4 : undefined);
  const qualified = known && eliminated != null ? teamCount - eliminated : null;
  return (
    <label className="form-group">
      Numero di squadre eliminate dopo il girone
      <select disabled={disabled} value={value ?? ""}
        onChange={event => onChange(event.target.value === "" ? null : Number(event.target.value))}>
        <option value="">Automatico{known ? ` · ${automatic ?? 4} eliminate` : ""}</option>
        {value != null && value > max && <option disabled value={value}>{value} · valore non valido</option>}
        {Array.from({ length: max + 1 }, (_, n) =>
          <option key={n} value={n}>{n === 0 ? "0 · Passano tutte" : n}</option>)}
      </select>
      <span className="stage-note" aria-live="polite">{qualified == null
        ? "Il numero automatico dipende dalle squadre confermate."
        : qualified < 2 ? "Devono qualificarsi almeno due squadre."
        : qualified === 24 ? "24 qualificate · 8 agli ottavi e 16 ai playoff."
        : `${qualified} squadre accedono alla fase finale.`}</span>
      {disabled && <span className="stage-note">Il girone è concluso. Il numero di eliminate è definitivo.</span>}
    </label>
  );
}
