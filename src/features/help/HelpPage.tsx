const sections = [
  ["Accesso e registrazione", "Registrati con email e password oppure continua con Google. Al primo accesso scegli un nome utente e se partecipi come Giocatore o Visitatore."],
  ["Giocatore o Visitatore", "Entrambi possono seguire il torneo e creare la Squadra Fanta. Solo il Giocatore può creare, cercare o entrare in una squadra reale. Per diventare Visitatore devi prima uscire dalla squadra attiva."],
  ["Profilo", "Nel Profilo trovi partite vinte, bicchieri centrati, bicchieri difesi, squadre precedenti e compagni. Puoi richiedere il collegamento a un giocatore già presente; un admin controllerà la richiesta."],
  ["Creare una squadra", "Apri La mia squadra, inserisci il nome, aggiungi facoltativamente un'immagine e seleziona Crea squadra. La squadra resta in cerca finché non accetti un secondo giocatore."],
  ["Cercare una squadra", "In La mia squadra cerca tra quelle con un posto libero e invia una richiesta. Puoi avere una sola richiesta pendente."],
  ["Gestire le richieste", "Il proprietario vede le richieste ricevute e può accettarle o rifiutarle. Accettando un giocatore, la squadra diventa completa e compare nella lista Fantabeer Pong."],
  ["Uscire o eliminare", "Puoi uscire in qualsiasi momento. Se esce il proprietario, la proprietà passa al compagno. Una squadra già usata viene archiviata; una mai usata può essere eliminata."],
  ["Squadra Fanta", "Scegli le squadre, nomina il capitano e controlla il riepilogo. Continua cambia fase ma non salva: solo Salva squadra rende definitive le scelte."],
  ["Modifiche non salvate", "Puoi tornare alle fasi completate. Se esci compare un avviso: puoi restare oppure scartare le modifiche."],
  ["Classifica Fanta", "Apri la voce separata Classifica Fanta nel menu per vedere posizioni, scelte e capitani di tutte le squadre Fanta."],
  ["Torneo e classifiche", "Overview Torneo mostra lo stato generale; Calendario contiene incontri e risultati; Classifiche mostra gironi e torneo."],
  ["Le tue partite", "Dopo la generazione del calendario trovi le partite assegnate alla tua squadra. Puoi proporre il risultato; basta l'approvazione di un avversario per renderlo ufficiale."],
  ["Approvare o rifiutare", "Le proposte avversarie compaiono con un badge. Puoi approvarle oppure rifiutarle indicando una motivazione; il tentativo resta nello storico."],
  ["Risultati e statistiche", "Marker e admin inseriscono bicchieri rimasti, centrati e difesi per ogni giocatore. Nei gironi il limite è 6; nelle fasi successive è 10."],
  ["Impostazioni", "Puoi cambiare nome, foto, password se usi email/password e tipo utente. Gli account solo Google gestiscono la password tramite Google."],
  ["Problemi comuni", "Se un'azione è disabilitata, leggi la motivazione mostrata accanto al pulsante. In caso di errore di accesso, verifica provider Firebase, connessione e dominio autorizzato."]
] as const;

export function HelpPage() {
  return (
    <div className="glass-card help-page">
      <div className="glass-card-header"><h2>Guida Fantabeer Pong</h2><p>Tutte le operazioni principali, in breve</p></div>
      <div className="help-grid">
        {sections.map(([title, content], index) => (
          <section className="help-section" key={title}>
            <span>{index + 1}</span><div><h3>{title}</h3><p>{content}</p></div>
          </section>
        ))}
      </div>
    </div>
  );
}
