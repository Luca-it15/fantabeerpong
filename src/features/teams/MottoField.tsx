const mottos = [
  "Siamo venuti per vincere, resteremo per bere.",
  "Poco talento, tanta sete.",
  "Sobri non ci avete mai visto giocare.",
  "La precisione è sopravvalutata.",
  "Il fegato è temporaneo, la gloria è eterna.",
  "Non promettiamo vittorie, promettiamo spettacolo.",
  "Il nostro problema è la mira.",
  "Professionisti del terzo tempo."
];

export function MottoField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  function generate() {
    const choices = mottos.filter((item) => item !== value);
    onChange(choices[Math.floor(Math.random() * choices.length)]);
  }
  return <div className="form-group">
    <label htmlFor="team-motto">Motto della squadra · facoltativo</label>
    <input id="team-motto" maxLength={100} value={value} onChange={(event) => onChange(event.target.value)}
      placeholder="Poco talento, tanta sete." />
    <small>Pubblico · evita dati personali · {value.length}/100</small>
    <button className="btn-ghost" type="button" onClick={generate}>🎲 Genera motto</button>
  </div>;
}
