# Le tue partite e approvazione dei risultati

## Obiettivo

Aggiungere una sezione `Le tue partite` che permetta ai giocatori registrati di:

- vedere soltanto le partite della propria squadra già assegnate;
- proporre il risultato di una partita;
- approvare o rifiutare una proposta inviata dalla squadra avversaria;
- consultare risultati ufficiali e tentativi rifiutati.

Un risultato proposto da un giocatore diventa ufficiale quando viene approvato da almeno un giocatore della squadra avversaria. Admin e marker mantengono la possibilità di inserire o correggere direttamente il risultato senza approvazione.

La modifica deve restare circoscritta al workflow dei risultati e alla nuova sezione. Formato del torneo, Fanta, profili e squadre non cambiano.

## Visibilità della sezione

La voce `Le tue partite` compare nel menu quando:

- l'utente ha `participationType: player`;
- l'utente appartiene a una squadra completa della competizione attiva;
- il calendario contiene almeno una partita assegnata a quella squadra.

La visibilità inizia dalla generazione del calendario, anche se la data di inizio della competizione è futura.

Viewer, giocatori senza squadra e membri di squadre non incluse nella competizione non vedono la voce.

La pagina non mostra incontri futuri i cui partecipanti non sono ancora determinati. Un match knockout compare soltanto quando `homeTeamId` e `awayTeamId` sono entrambi assegnati e una delle due squadre è quella dell'utente.

## Struttura della pagina

La pagina utilizza tre filtri:

1. `Da giocare`
2. `Da approvare`
3. `Concluse`

Ogni filtro mostra un conteggio.

### Da giocare

Contiene:

- partite assegnate senza proposta attiva;
- partite con ultimo tentativo rifiutato e quindi nuovamente proponibili;
- partite per cui l'utente ha inviato una proposta ancora in attesa, mostrate in sola lettura con stato `In attesa dell'avversario`.

### Da approvare

Contiene soltanto proposte attive inviate da un giocatore della squadra avversaria.

Il conteggio alimenta anche il badge della voce `Le tue partite` nel menu.

### Concluse

Contiene:

- partite con risultato ufficiale;
- cronologia delle proposte rifiutate;
- eventuali correzioni effettuate da admin o marker.

## Modello di proposta

Le proposte vengono archiviate come sottocollezione del match:

`competitions/{competitionId}/matches/{matchId}/resultProposals/{proposalId}`

Ogni documento contiene almeno:

- `id`;
- `competitionId`;
- `matchId`;
- `attemptNumber`;
- `status`: `pending`, `approved`, `rejected`, `superseded`;
- `homeTeamId`;
- `awayTeamId`;
- `homeScore`;
- `awayScore`;
- `winnerTeamId`;
- `proposerUserId`;
- `proposerTeamId`;
- `proposerDisplayName`;
- `createdAt`;
- `resolvedAt`;
- `resolvedByUserId`;
- `resolvedByTeamId`;
- `resolvedByDisplayName`;
- `rejectionReason`;
- `officialResultVersion`.

Le proposte risolte sono immutabili.

Per ogni match può esistere una sola proposta `pending`.

Il match mantiene campi denormalizzati per letture efficienti:

- `activeResultProposalId`;
- `resultProposalStatus`;
- `resultVersion`;
- `resultSource`: `player-approved`, `admin`, `marker`;
- `resultEnteredByUserId`;
- `resultApprovedByUserId`;
- `resultUpdatedAt`.

I campi esistenti `homeScore`, `awayScore`, `winnerTeamId`, `status` e `completedAt` continuano a rappresentare esclusivamente il risultato ufficiale.

## Regole di proposta

Una proposta può essere creata quando:

- il match ha entrambe le squadre assegnate;
- il match non è uno shoutout individuale;
- l'utente appartiene a una delle due squadre;
- la squadra dell'utente è ancora attiva nella competizione;
- il match non ha già un risultato ufficiale;
- non esiste una proposta `pending`;
- punteggi e vincitore rispettano le stesse regole oggi applicate all'inserimento ufficiale.

Punteggio e vincitore sono obbligatori.

Le statistiche individuali sono facoltative e non fanno parte dell'approvazione iniziale. Possono essere aggiunte successivamente dal workflow amministrativo esistente.

Qualsiasi giocatore delle due squadre può inviare una nuova proposta dopo un rifiuto. La nuova proposta crea un nuovo documento e incrementa `attemptNumber`; il tentativo precedente resta immutabile.

## Approvazione

Una proposta può essere approvata quando:

- è ancora `pending`;
- l'utente appartiene alla squadra opposta rispetto a `proposerTeamId`;
- l'utente appartiene a una delle due squadre del match;
- il match non è già ufficiale.

Il compagno del proponente non può approvare.

È sufficiente una singola approvazione valida. L'operazione atomica:

1. ricontrolla stato del match e della proposta;
2. marca la proposta `approved`;
3. copia il risultato nei campi ufficiali del match;
4. imposta origine, autore e approvatore;
5. aggiorna classifiche e avanzamento knockout con la logica esistente;
6. chiude eventuali stati di notifica;
7. rende il risultato visibile nel calendario e nel tabellone principale.

Approvazioni concorrenti successive ricevono uno stato già risolto e non modificano nuovamente il risultato.

## Rifiuto

Una proposta può essere rifiutata dagli stessi utenti autorizzati ad approvarla.

La motivazione è obbligatoria, viene normalizzata e deve avere una lunghezza compresa tra 3 e 500 caratteri.

L'operazione:

1. marca la proposta `rejected`;
2. registra autore, squadra, data e motivazione;
3. rimuove il riferimento alla proposta attiva dal match;
4. rende la partita nuovamente proponibile;
5. conserva integralmente il tentativo nello storico.

## Inserimento diretto di admin e marker

Admin e marker possono inserire il risultato ufficiale utilizzando il workflow esistente.

Il salvataggio diretto:

- non richiede approvazione;
- applica le stesse validazioni di punteggio;
- se esiste una proposta pending, la marca `superseded`;
- registra `resultSource` come `admin` o `marker`;
- registra l'utente che ha eseguito l'operazione;
- incrementa `resultVersion`;
- aggiorna normalmente calendario, classifiche e avanzamento.

Se il risultato era già ufficiale, admin e marker possono correggerlo. Ogni correzione crea un record storico:

`competitions/{competitionId}/matches/{matchId}/resultHistory/{versionId}`

Il record contiene risultato precedente, risultato nuovo, autore, ruolo, motivazione tecnica opzionale e timestamp.

I giocatori non possono modificare un risultato ufficiale.

## Notifiche interne

Le notifiche sono interne all'applicazione; non vengono introdotte email o push browser.

Collezione:

`users/{userId}/notifications/{notificationId}`

Una notifica contiene:

- `type`;
- `competitionId`;
- `matchId`;
- `proposalId`;
- `title`;
- `message`;
- `read`;
- `createdAt`;
- `resolvedAt`.

Quando viene creata una proposta:

- viene creata una notifica per ciascun giocatore della squadra avversaria;
- il badge `Le tue partite` conta le proposte pending che l'utente è autorizzato a risolvere;
- notifiche duplicate per lo stesso utente e proposta non sono consentite.

Quando una proposta viene approvata, rifiutata o superata:

- le notifiche relative vengono risolte;
- il badge diminuisce;
- lo stato resta consultabile nella pagina.

Proposte rifiutate e risultati approvati non incrementano il badge.

## Sicurezza e operazioni server-side

I client non scrivono direttamente:

- risultati ufficiali dei match;
- proposte;
- storico;
- notifiche.

Il workflow utilizza Cloud Functions callable:

- `proposeMatchResult`;
- `approveMatchResult`;
- `rejectMatchResult`;
- aggiornamento del salvataggio diretto admin/marker tramite una funzione server-side condivisa.

Ogni callable usa `requireProfile` e carica dal server:

- match;
- competizione;
- squadre;
- membership dell'utente;
- proposta attiva;
- ruolo di sicurezza.

Le operazioni di proposta e risoluzione usano transazioni Firestore per garantire:

- una sola proposta pending;
- una sola risoluzione;
- nessun risultato ufficiale sovrascritto da un giocatore;
- nessuna auto-approvazione;
- aggiornamento coerente di proposta, match e notifiche.

Le regole Firestore consentono letture mirate agli utenti coinvolti e negano scritture client alle nuove collezioni.

## Riutilizzo della logica risultati

La validazione e l'applicazione del risultato ufficiale devono essere estratte dalla funzione client `saveMatchResult` in un'unità server-side condivisa.

Questa unità deve:

- validare vincitore e punteggi;
- aggiornare il match;
- risolvere l'avanzamento knockout;
- aggiornare lo stato della competizione per gironi, shotout e fase finale;
- produrre lo stesso risultato indipendentemente dall'origine `player-approved`, `admin` o `marker`.

Il client non deve duplicare questa logica.

## Gestione delle statistiche individuali

Le statistiche individuali non bloccano proposta e approvazione.

Nella prima versione:

- una proposta giocatore contiene solo risultato e vincitore;
- il risultato approvato è ufficiale anche senza statistiche;
- admin e marker possono continuare a inserire o correggere le statistiche tramite il workflow esistente;
- eventuali statistiche mancanti sono rappresentate come `Non inserite`.

La funzione di salvataggio statistiche continua a verificare che il risultato sia ufficiale e che i quattro partecipanti corrispondano alle squadre del match.

## Stati ed errori

Messaggi principali:

- `Proposta inviata. In attesa dell'approvazione avversaria.`
- `Risultato approvato e pubblicato.`
- `Proposta rifiutata. È possibile inviare un nuovo risultato.`
- `Esiste già una proposta in attesa per questa partita.`
- `Solo un giocatore della squadra avversaria può approvare o rifiutare.`
- `Il risultato è già ufficiale.`
- `La partita non ha ancora entrambe le squadre assegnate.`

Le azioni sono disabilitate durante l'operazione e gli errori concorrenti vengono riletti dal server.

## Accessibilità e responsive

- I filtri sono controlli nativi con conteggi testuali.
- Gli stati non dipendono dal solo colore.
- La proposta mostra sempre squadre, punteggio, autore e stato.
- Approva e Rifiuta sono azioni distinte; il rifiuto apre un dialog con motivazione obbligatoria.
- Il focus torna alla card della partita dopo la chiusura del dialog.
- Su mobile le card restano a colonna singola e le azioni occupano larghezza adeguata.
- Il badge ha un'etichetta accessibile, per esempio `1 risultato da approvare`.

## Criteri di verifica

I test devono dimostrare che:

- un giocatore vede soltanto match assegnati alla propria squadra;
- i match knockout senza entrambe le squadre non compaiono;
- la voce appare dalla generazione del calendario;
- un viewer o giocatore senza squadra non accede alla pagina;
- un membro di una delle due squadre può proporre;
- non può esistere più di una proposta pending;
- il compagno del proponente non può approvare;
- un avversario può approvare;
- un avversario può rifiutare solo con motivazione valida;
- approvazione e rifiuto concorrenti producono una sola risoluzione;
- un'approvazione aggiorna il match ufficiale e l'avanzamento;
- un rifiuto conserva lo storico e permette un nuovo tentativo;
- admin e marker salvano direttamente e superano una proposta pending;
- una correzione admin/marker crea uno storico versionato;
- i giocatori non modificano risultati ufficiali;
- le notifiche vengono create soltanto per gli avversari;
- il badge conta soltanto proposte pending risolvibili;
- il calendario principale mostra esclusivamente risultati ufficiali;
- le statistiche mancanti non bloccano il risultato.

## Fuori ambito

- notifiche push;
- email;
- chat tra squadre;
- allegati o fotografie del tabellone;
- approvazione da entrambi i giocatori avversari;
- modifica dei risultati ufficiali da parte dei giocatori;
- visualizzazione di avversari knockout ancora sconosciuti;
- modifica delle regole di punteggio o del formato del torneo.
