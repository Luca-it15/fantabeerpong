# Fanta Beer Pong

Applicazione single-page per gestire anagrafica giocatori, squadre reali, competizioni di beer pong e ranking fantasy, costruita per Firebase Hosting + Firestore + Firebase Auth.

## Stack

- React + TypeScript + Vite
- Firebase Auth per registrazione/login
- Firestore per anagrafica, competizioni, calendario, risultati e squadre fanta
- Firebase Hosting per il deploy frontend
- Firebase Storage per foto profilo e immagini squadra
- Firebase Cloud Functions per squadre, collegamenti legacy e statistiche atomiche
- Vitest per regole di dominio e test di regressione

## Cosa fa

- Anagrafica giocatori con nome, cognome, soprannome opzionale e immagine profilo caricata dagli admin
- Creazione squadre a partire dai giocatori registrati
- Gestione di competizioni multiple con intervallo di inizio/fine
- Blocco alla creazione di competizioni con intervalli sovrapposti
- Calendario automatico per competizione attiva
- Numero di tavoli configurabile per competizione
- Assegnazione automatica dei tavoli in ordine di blocco
- Avvio esplicito del torneo con una partita Live per tavolo
- Avanzamento automatico della partita Live dopo il salvataggio del risultato
- Due formati supportati:
  - eliminazione diretta
  - gironi + fase finale
- Modalita match:
  - partita secca
  - andata e ritorno
- Squadra fanta da 5 squadre reali
- Scelta del capitano dopo la selezione delle 5 squadre, riordinando la lista verso destra
- Deadline impostabile dall'admin per bloccare modifiche a squadra fanta e capitano
- Ranking fanta live con bonus vittorie, tavolo pulito, finaliste e capitano vincente in finale

## Struttura dati Firestore

- `settings/main`: id della competizione attiva
- `players/{playerId}`: anagrafica giocatori
- `teams/{teamId}`: squadre create a partire dai giocatori
- `competitions/{competitionId}`: configurazione, intervallo temporale e squadre incluse
- `competitions/{competitionId}/matches/{matchId}`: calendario, tavolo, ordine e risultati della competizione
- `competitions/{competitionId}/fantasyTeams/{uid}`: rosa fanta del singolo utente per quella competizione
- `users/{uid}`: profilo applicativo e ruolo (`player` o `admin`)
- `publicProfiles/{uid}`: proiezione pubblica senza email
- `teamJoinRequests/{requestId}`: richieste di ingresso nelle squadre
- `teamMemberships/{membershipId}`: storico squadre e compagni
- `legacyPlayerLinkRequests/{requestId}`: richieste di collegamento ai giocatori esistenti
- `statEvents/{eventId}`: contributi individuali idempotenti per partita

## Profili e squadre

- Il primo accesso richiede nome utente e tipo `player` o `viewer`.
- Entrambi possono giocare al Fanta; solo i player gestiscono squadre reali.
- Ogni player può avere una sola squadra attiva.
- Le squadre complete hanno due giocatori e compaiono nella lista del torneo.
- Se il proprietario esce, la proprietà passa al compagno.
- Le squadre già usate vengono archiviate e mantengono lo storico.
- Canestri e difese sono ripartiti per giocatore con limite 6 nei gironi e 10 nelle fasi successive.

La procedura di migrazione è in `docs/migration/user-profiles-and-teams.md`.

## Regole di business implementate

- Ogni vittoria nel fanta vale 10 punti
- Ogni utente puo salvare una sola squadra fanta da 5 squadre per competizione
- Se una squadra vince lasciando gli avversari a 0 prende 70 punti bonus
- Le due squadre che arrivano in finale prendono 50 punti bonus
- Il capitano raddoppia solo i punti della finale se arriva in finale e la vince
- L'ultima squadra nella lista ordinata della rosa fanta e il capitano
- Nei gironi l'ordinamento usa:
  1. vittorie
  2. differenza punti fatti/subiti
  3. punti fatti
  4. nome squadra
- Nella fase a eliminazione diretta con andata/ritorno avanza chi ha piu vittorie nei due leg
- Se il conto vittorie e pari, vale la somma dei punti segnati nei due match
- Se anche il totale e pari, passa il vincitore del secondo leg
- Se il tabellone non e una potenza di 2, vengono generati bye automatici
- `tableCount` indica quanti tavoli sono disponibili
- `tournamentStartedAt` distingue il calendario preparato dal torneo avviato
- `activeMatchIdsByTable` contiene al massimo una partita Live per tavolo
- Ogni match memorizza `tableNumber` e `tableOrder`
- All'avvio i primi match occupano i tavoli disponibili; quando un tavolo si libera riceve subito il successivo match del Blocco 1, poi del Blocco 2 e infine del Blocco 3
- Ogni squadra disputa una sola partita per blocco e non può essere Live contemporaneamente su più tavoli
- Un risultato ufficiale libera atomicamente il tavolo e attiva la successiva partita compatibile
- Una squadra non puo essere Live contemporaneamente su due tavoli

## Setup locale

1. Installa le dipendenze:
   ```bash
   npm install
   ```
2. Copia `.env.example` in `.env` e inserisci le chiavi Firebase.
3. Avvia il progetto:
   ```bash
   npm run dev
   ```

## Deploy su Firebase

1. Esegui la build:
   ```bash
   npm run build
   ```
2. Inizializza il progetto Firebase locale se non lo hai gia fatto.
3. Pubblica hosting e regole:
   ```bash
   firebase deploy --only hosting,firestore
   ```

## Ambiente staging

Lo staging usa un progetto Firebase separato, configurato nell'alias `staging`
di `.firebaserc`. Le credenziali web locali sono lette da `.env.staging`, che
non viene versionato.

Avvio locale collegato allo staging:

```bash
npm run dev:staging
```

Build e anteprima staging:

```bash
npm run build:staging
npm run preview:staging
```

Deploy completo sul solo progetto staging:

```bash
npm run deploy:staging
```

## Bootstrapping admin

La registrazione crea sempre un utente con ruolo `player`.
Per impostare il primo admin, modifica manualmente in Firestore il documento `users/{uid}` e cambia `role` in `admin`.
Da quel momento solo gli admin possono:

- creare e modificare giocatori
- creare squadre dai giocatori
- creare e attivare competizioni
- generare calendario e fase finale
- inserire risultati
- caricare immagini profilo dei giocatori
