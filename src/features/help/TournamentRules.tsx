import "./tournamentRules.css";

const phases = [
  ["Qualificazioni", "Ogni squadra gioca due manche da un minuto e somma i punteggi. Dopo le due manche, l’organizzatore tocca «Estrai» accanto al totale della squadra. Ogni numero esce una sola volta."],
  ["Campionato", "Ogni squadra disputa tre partite nel girone unico. Le prime 8 passano agli ottavi. Le squadre dalla 9ª alla 24ª giocano gli spareggi. Dalla 25ª in poi sono eliminate."],
  ["Spareggi", "La 9ª affronta la 24ª, la 10ª affronta la 23ª e così via fino alla 16ª contro la 17ª. Le 8 vincitrici accedono agli ottavi."],
  ["Dagli ottavi alla finale", "Le 8 qualificate direttamente incontrano le 8 vincitrici degli spareggi. Chi vince avanza ai quarti, poi alle semifinali e infine alla finale."]
] as const;

const rules = [
  ["Rimbalzo", "Se la pallina rimbalza sul tavolo ed entra in un bicchiere, il tiro vale doppio. Dopo il rimbalzo gli avversari possono respingerla."],
  ["Soffio", "Se la pallina gira nel bicchiere, puoi soffiare per farla uscire. Il salvataggio vale solo se la pallina esce prima di toccare l’acqua."],
  ["Gomito", "Quando tiri, tieni il gomito dietro la linea del tavolo."],
  ["Ball back", "Se entrambi i compagni di squadra fanno centro nello stesso turno, recuperano entrambe le palline e tirano di nuovo."],
  ["On fire", "Se fai centro per tre tiri consecutivi, continui a tirare fino al primo errore."],
  ["Isola", "Una sola volta a partita per squadra, puoi dichiarare un bicchiere isolato prima del tiro. Se lo centri, vale doppio. Se centri un altro bicchiere, il tiro non vale."],
  ["Ultimo bicchiere", "Quando una squadra centra l’ultimo bicchiere, gli avversari hanno la possibilità di pareggiare."],
  ["Bicchiere personale", "Tieni d’occhio il tuo bicchiere. Se un avversario ci fa centro, la partita finisce subito e vince la sua squadra."]
] as const;

export function TournamentRules() {
  return (
    <article className="glass-card tournament-rules">
      <h2>Regolamento</h2>
      <p>Per partecipare basta che l’iscrizione della squadra sia confermata, anche con un solo giocatore registrato. Le squadre in attesa di conferma non partecipano.</p>
      <h3>Formula Champions a tre partite</h3>
      <ol className="rules-phases">
        {phases.map(([title, text]) => <li key={title}><h4>{title}</h4><p>{text}</p></li>)}
      </ol>
      <p className="rules-ties">
        <strong>A parità di punti nel girone</strong> si confrontano, nell’ordine, le vittorie,
        il totale delle qualificazioni e il punteggio della manche migliore.
        Se la parità rimane, passa avanti chi ha estratto il numero più basso.
      </p>
      <h3>Regole al tavolo</h3>
      <div className="help-grid">
        {rules.map(([title, text], index) => (
          <section className="help-section" key={title}>
            <span aria-hidden="true">{index + 1}</span>
            <div><h4>{title}</h4><p>{text}</p></div>
          </section>
        ))}
      </div>
    </article>
  );
}
