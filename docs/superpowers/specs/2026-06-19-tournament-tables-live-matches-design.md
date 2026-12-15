# Tavoli e partite Live - Design

## Obiettivo

Introdurre i tavoli fisici nel torneo di Beer Pong. Ogni partita deve essere assegnata a un tavolo, ogni tavolo può ospitare una sola partita alla volta e il calendario deve mostrare con una label turchese `Live` le partite attualmente in corso.

## Requisiti approvati

- L'admin imposta il numero di tavoli della competizione.
- Il numero di tavoli deve essere un intero maggiore di zero.
- Alla generazione del calendario il sistema assegna automaticamente e in modo bilanciato un tavolo a ogni partita.
- Prima dell'avvio del torneo l'admin può modificare manualmente il tavolo assegnato alle partite.
- Dopo l'avvio del torneo le assegnazioni manuali sono bloccate.
- La generazione del calendario non rende alcuna partita `Live`.
- L'admin avvia esplicitamente il torneo tramite il comando `Avvia torneo`.
- All'avvio viene attivata al massimo una partita per ogni tavolo.
- Una partita rimane `Live` fino alla registrazione del risultato.
- Dopo il risultato, il sistema attiva automaticamente la successiva partita giocabile dello stesso tavolo.
- Una squadra non può essere contemporaneamente `Live` su due tavoli.
- Se la prossima partita nella coda di un tavolo contiene una squadra già impegnata, viene temporaneamente saltata in favore della prima partita successiva compatibile.
- Spareggi, turni a eliminazione diretta e altre partite generate dopo l'avvio ricevono automaticamente tavolo e ordine. Le prime partite compatibili vengono attivate senza un nuovo comando admin.
- Nel calendario ogni partita mostra il proprio tavolo.
- La label `Live` usa il turchese già definito dal tema dell'applicazione.

## Modello dati

### Competizione

`TournamentSettings` viene esteso con:

```ts
tableCount: number;
tournamentStartedAt: string | null;
activeMatchIdsByTable: Record<string, string>;
```

- `tableCount` è il numero di tavoli configurato.
- `tournamentStartedAt` distingue un calendario preparato da un torneo effettivamente avviato.
- `activeMatchIdsByTable` è la fonte autorevole delle partite Live. La chiave è il numero del tavolo convertito in stringa.

La mappa delle partite attive viene persistita per garantire che una partita già iniziata non perda la label `Live` quando cambia la disponibilità delle squadre sugli altri tavoli.

### Partita

`Match` viene esteso con:

```ts
tableNumber: number;
tableOrder: number;
```

- `tableNumber` identifica il tavolo assegnato.
- `tableOrder` stabilisce la priorità della partita nella coda del tavolo.

Lo stato esistente della partita rimane `scheduled`, `completed` o `bye`. `Live` è uno stato operativo separato, determinato dall'appartenenza del match a `activeMatchIdsByTable`.

### Compatibilità con dati esistenti

- Le competizioni prive di `tableCount` vengono normalizzate con valore predefinito `1`.
- Le competizioni prive di `tournamentStartedAt` sono considerate non avviate.
- Le mappe attive mancanti vengono normalizzate a `{}`.
- Le partite storiche senza tavolo vengono visualizzate senza label Live; una rigenerazione del calendario assegna i nuovi campi.

## Assegnazione automatica

Le partite giocabili vengono ordinate usando l'ordine torneo già esistente:

1. fase;
2. turno;
3. coppia;
4. gara di andata/ritorno.

Il sistema assegna ogni partita al tavolo con il minor numero di partite già assegnate. A parità viene scelto il tavolo col numero più basso. `tableOrder` è progressivo all'interno del tavolo.

I match `bye` e i placeholder che non hanno ancora entrambe le squadre non diventano Live. Possono mantenere un'assegnazione preparatoria, ma vengono ignorati fino a quando diventano partite concretamente giocabili.

Quando vengono creati spareggi o nuovi turni dopo l'avvio:

- si considerano i carichi correnti dei tavoli;
- le nuove partite vengono distribuite a partire dal tavolo meno carico;
- dopo il salvataggio si riempiono automaticamente gli eventuali tavoli liberi.

## Modifica manuale prima dell'avvio

Nel pannello admin, dopo la generazione del calendario e prima di `Avvia torneo`, ogni partita presenta un selettore `Tavolo`.

Il salvataggio:

- accetta solo numeri compresi tra `1` e `tableCount`;
- ricalcola `tableOrder` per entrambi i tavoli interessati;
- viene rifiutato se `tournamentStartedAt` è valorizzato;
- non modifica squadre, fase o struttura del tabellone.

La modifica del numero complessivo dei tavoli dopo la generazione richiede la rigenerazione del calendario. La rigenerazione azzera risultati, assegnazioni attive e stato di avvio, coerentemente con il comportamento distruttivo già esistente.

## Avvio del torneo

Il comando admin `Avvia torneo` è disponibile quando:

- esiste un calendario;
- il torneo non è già avviato;
- `tableCount` è valido.

L'operazione imposta `tournamentStartedAt` e seleziona le partite iniziali tramite la stessa procedura usata per ogni avanzamento automatico.

Per ogni tavolo libero, in ordine crescente:

1. si considerano le partite `scheduled` del tavolo ordinate per `tableOrder`;
2. si ignorano bye, placeholder e partite non appartenenti alla fase attualmente giocabile;
3. si ignorano le partite che contengono una squadra già presente in una partita Live;
4. la prima partita compatibile viene registrata in `activeMatchIdsByTable`.

Se nessuna partita è compatibile, il tavolo resta temporaneamente libero.

## Avanzamento Live

La registrazione ufficiale di un risultato e l'avanzamento Live devono avvenire nello stesso flusso server-side.

Dopo aver completato un match:

1. il match viene rimosso da `activeMatchIdsByTable`;
2. vengono eliminati dalla mappa eventuali riferimenti non più validi;
3. vengono raccolte le squadre ancora impegnate nelle partite Live;
4. tutti i tavoli liberi vengono esaminati in ordine crescente;
5. per ciascun tavolo viene scelta la prima partita compatibile secondo la coda.

Il ricalcolo di tutti i tavoli liberi è necessario perché la conclusione di una partita può sbloccare una partita precedentemente saltata su un tavolo diverso.

L'aggiornamento deve essere atomico nel motore server-side dei risultati, così due risultati salvati quasi contemporaneamente non possono produrre due partite Live sullo stesso tavolo o impegnare la stessa squadra su tavoli diversi.

## Fasi giocabili

Una partita può diventare Live solo se appartiene alla fase resa disponibile dalla competizione:

- `groups`: partite dei gironi;
- `shotout`: partite di spareggio;
- `knockout`: partite del solo `visibleKnockoutRound`;
- `completed` o `setup`: nessuna nuova partita Live.

Quando viene generata o resa visibile una nuova fase a torneo già avviato, il sistema assegna i nuovi match e riempie subito i tavoli liberi.

## Interfaccia admin

### Configurazione competizione

Nel passaggio `Formato` viene aggiunto il campo numerico `Numero tavoli`, con minimo `1`.

Il riepilogo mostra anche il numero di tavoli.

### Andamento

Dopo la generazione del calendario viene mostrato:

- prima dell'avvio: pulsante primario `Avvia torneo`;
- dopo l'avvio: indicazione `Torneo avviato`;
- elenco delle partite con selettore tavolo modificabile solo prima dell'avvio.

Il pulsante di rigenerazione mantiene l'attuale conferma distruttiva e specifica che il torneo tornerà allo stato non avviato.

## Calendario pubblico

Ogni scheda partita mostra `Tavolo N`.

Se l'id della partita è presente in `activeMatchIdsByTable`, la scheda mostra anche:

```text
Live
```

La label usa una classe dedicata basata sulle variabili turchesi esistenti:

- colore testo `var(--accent)`;
- sfondo `var(--accent-soft)`;
- bordo `var(--accent)`.

La label compare nei gironi, negli spareggi e nel tabellone a eliminazione diretta.

## Validazioni e sicurezza

- `tableCount >= 1`.
- `tableNumber` deve essere compreso tra `1` e `tableCount`.
- Solo un admin può avviare il torneo o cambiare assegnazione.
- Nessuna assegnazione manuale è consentita dopo l'avvio.
- Un match completato o bye non può essere attivo.
- Un tavolo può avere al massimo un match attivo.
- Una squadra può comparire in al massimo un match attivo.
- Un risultato ufficiale può essere registrato solo per una partita Live dopo l'avvio, salvo eventuali percorsi amministrativi di correzione esplicitamente già supportati. Il vincolo viene applicato nel motore server-side, non soltanto nella UI.

## Test

### Dominio

- valore predefinito e validazione di `tableCount`;
- distribuzione bilanciata e deterministica;
- ricalcolo degli ordini dopo modifica manuale;
- selezione della prima partita per tavolo;
- esclusione di bye, placeholder e fasi non visibili;
- salto di una partita con squadra già impegnata;
- permanenza della partita Live fino al risultato;
- riempimento di tutti i tavoli liberati o sbloccati;
- nessuna nuova partita Live a competizione conclusa.

### Servizi e backend

- avvio atomico del torneo;
- rifiuto delle modifiche tavolo dopo l'avvio;
- avanzamento atomico dopo risultato admin;
- avanzamento atomico dopo risultato proposto e approvato dai giocatori;
- assegnazione e attivazione automatica di spareggi e nuovi turni;
- reset e rigenerazione azzerano `tournamentStartedAt` e `activeMatchIdsByTable`.

### UI

- campo numero tavoli nell'admin;
- selettore tavolo disponibile solo prima dell'avvio;
- pulsante `Avvia torneo` nello stato corretto;
- tavolo mostrato in tutte le tipologie di calendario;
- label `Live` turchese esclusivamente sui match attivi.

## Fuori ambito

- prenotazione manuale dell'orario delle partite;
- durata stimata o timer generale del tavolo;
- pausa e ripresa del torneo;
- cambio tavolo di una partita già Live;
- gestione di tavoli temporaneamente fuori servizio.
