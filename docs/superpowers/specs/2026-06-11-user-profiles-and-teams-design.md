# Profili Utente e Squadre - Specifica di Progettazione

## Obiettivo

Evolvere Fantabeer Pong da applicazione amministrativa con giocatori separati dagli account a piattaforma in cui gli utenti registrati possono seguire il torneo, partecipare come giocatori, creare e gestire squadre reali, giocare al Fanta e consultare statistiche e storico.

La modifica include un refactoring mirato dei file con troppe responsabilità, senza riscrivere la logica torneo già funzionante.

## Decisioni Approvate

- I giocatori legacy restano disponibili e collegabili a un account tramite richiesta approvata da un admin.
- Il tipo di partecipazione viene scelto dopo il primo accesso e può essere cambiato dalle impostazioni.
- Esistono due tipi di partecipazione:
  - `player`: partecipa al torneo, può gestire una squadra reale e può giocare al Fanta;
  - `viewer`: segue il torneo e può giocare al Fanta, ma non può appartenere a una squadra reale.
- Il tipo di partecipazione è separato dai permessi applicativi `user`, `marker` e `admin`.
- Un giocatore può appartenere a una sola squadra attiva.
- Le squadre hanno esattamente due membri quando sono complete.
- Se il proprietario esce da una squadra completa, la proprietà passa al compagno.
- Le squadre già usate vengono archiviate, non eliminate.
- Le statistiche individuali vengono calcolate dai risultati validati lato server.
- Il backend sensibile viene implementato con Firebase Cloud Functions.
- L'interfaccia mantiene palette, tipografia e identità visiva esistenti.
- La progettazione UX applica le euristiche di Nielsen e le regole d'oro di Shneiderman.

## Stato Attuale e Problemi

### File sovraccarichi

- `src/App.tsx`, circa 1.393 righe: autenticazione, navigazione, sottoscrizioni, stato globale, derivazioni, comandi e composizione UI.
- `src/utils/tournament.ts`, circa 1.259 righe: sorteggi, gironi, classifiche, spareggi, tabellone, avanzamento, reset e validazione.
- `src/services/tournamentService.ts`, circa 736 righe: repository Firestore, normalizzazione, orchestrazione torneo, risultati, utenti, giocatori e squadre.
- `src/components/app/AdminTabContent.tsx`, circa 618 righe: tutte le sezioni amministrative e un contratto di proprietà molto ampio.
- `src/styles.css`, circa 1.423 righe: stili globali, layout, componenti e responsive nello stesso file.

### Modello dati

`players` e `users` sono entità separate. Le squadre sono create solo dagli admin usando record `players`; gli utenti autenticati non gestiscono il proprio profilo reale o la propria squadra. Le immagini sono salvate come Data URL in Firestore e Firebase Storage non è inizializzato.

### Sicurezza e affidabilità

Le mutazioni complesse sono eseguite dal client. Le regole Firestore proteggono i ruoli principali ma non possono garantire da sole operazioni multi-documento quali accettazione di una richiesta, trasferimento proprietà e aggiornamento coerente delle statistiche.

### Test

Non esiste una suite automatizzata. La baseline compila con `npm run build`, con un avviso Vite per bundle superiore a 500 kB.

## Architettura Obiettivo

### Frontend

React e TypeScript restano invariati. L'applicazione viene organizzata per dominio:

- `app`: shell, navigazione e routing interno;
- `auth`: accesso, registrazione e onboarding;
- `profiles`: profilo pubblico, storico e impostazioni;
- `teams`: creazione, ricerca, richieste e gestione;
- `competitions`: configurazione e avanzamento torneo;
- `matches`: calendario, risultato e statistiche per partita;
- `fantasy`: rosa e classifica Fanta;
- `admin`: ruoli, collegamenti legacy e strumenti amministrativi;
- `help`: guida utente;
- `shared`: componenti, formati, feedback ed elaborazione immagini.

La shell compone feature autonome. Ogni feature espone componenti, hook e servizi focalizzati, senza concentrare lo stato in `App.tsx`.

### Firebase

- Firebase Auth: email/password e Google.
- Firestore: dati applicativi e storico.
- Firebase Storage: foto profilo e immagini squadra.
- Cloud Functions callable: mutazioni multi-documento e operazioni privilegiate.
- Firebase Emulator Suite: test di Functions, Firestore Rules e Storage Rules.

Le letture pubbliche o autenticate possono restare sottoscrizioni Firestore. Le mutazioni sensibili passano dalle Functions.

## Autorizzazione

### Ruolo di sicurezza

`securityRole`:

- `user`: permessi ordinari;
- `marker`: può inserire risultati;
- `admin`: amministra torneo, utenti e collegamenti legacy.

Il campo legacy `role` viene letto durante la migrazione ma sostituito gradualmente da `securityRole`.

### Tipo di partecipazione

`participationType`:

- `player`;
- `viewer`.

Non concede privilegi amministrativi. Un utente può essere, per esempio, `securityRole: admin` e `participationType: viewer`.

### Cambio tipo

- `viewer -> player`: consentito.
- `player -> viewer`: consentito solo se `activeTeamId` è nullo e non ci sono richieste squadra pendenti; l'interfaccia spiega come risolvere l'impedimento.

## Modello Dati Firestore

I timestamp sono Firestore Timestamp. I campi derivati sono aggiornati solo da Functions o admin autorizzati.

### `users/{uid}`

```ts
interface UserProfile {
  uid: string;
  username: string;
  usernameNormalized: string;
  email: string;
  profileImageUrl: string | null;
  participationType: "player" | "viewer" | null;
  securityRole: "user" | "marker" | "admin";
  authProviders: Array<"password" | "google.com">;
  canChangePassword: boolean;
  activeTeamId: string | null;
  linkedLegacyPlayerId: string | null;
  stats: {
    matchesWon: number;
    cupsHit: number;
    cupsDefended: number;
  };
  onboardingCompleted: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

L'email viene sincronizzata da Firebase Auth. Per Google è obbligatoriamente l'email restituita dal provider. `canChangePassword` è derivato dai provider collegati e non è una fonte di autorizzazione.

### `players/{playerId}`

La collezione legacy resta disponibile:

```ts
interface LegacyPlayer {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string | null;
  profileImageUrl: string | null;
  linkedUserId: string | null;
  linkStatus: "unlinked" | "pending" | "linked";
}
```

I nuovi utenti non richiedono un duplicato in `players`. I riferimenti ai partecipanti usano un'identità unificata con `userId` e, per lo storico pregresso, `legacyPlayerId`.

### `legacyPlayerLinkRequests/{requestId}`

```ts
interface LegacyPlayerLinkRequest {
  requesterUserId: string;
  legacyPlayerId: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: Timestamp;
  reviewedAt: Timestamp | null;
}
```

Un legacy player può avere una sola richiesta approvata. Un admin può scollegare e correggere l'associazione senza cancellare lo storico.

### `teams/{teamId}`

```ts
interface Team {
  id: string;
  name: string;
  nameNormalized: string;
  imageUrl: string | null;
  ownerId: string;
  memberIds: string[];
  memberSnapshots: TeamMemberSnapshot[];
  status: "recruiting" | "complete" | "archived";
  usedInCompetition: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  archivedAt: Timestamp | null;
}
```

Invarianti:

- `memberIds` contiene uno o due UID univoci;
- `ownerId` appartiene sempre a `memberIds`;
- `recruiting` ha un membro;
- `complete` ha due membri;
- `archived` non è selezionabile per nuove competizioni;
- solo squadre `complete` compaiono nella lista Fantabeer Pong.

`memberSnapshots` supporta la visualizzazione rapida; lo storico autorevole delle formazioni è nelle partecipazioni e nei match.

### `teamJoinRequests/{requestId}`

```ts
interface TeamJoinRequest {
  teamId: string;
  requesterId: string;
  ownerId: string;
  status: "pending" | "accepted" | "rejected" | "cancelled" | "expired";
  createdAt: Timestamp;
  resolvedAt: Timestamp | null;
}
```

Un giocatore può avere una sola richiesta pendente. Una squadra può ricevere più richieste, ma solo una può essere accettata. L'accettazione invalida atomicamente le altre richieste rilevanti.

### `teamMemberships/{membershipId}`

```ts
interface TeamMembership {
  userId: string;
  teamId: string;
  teammateIds: string[];
  startedAt: Timestamp;
  endedAt: Timestamp | null;
  endReason: "left" | "team_archived" | "admin_correction" | null;
}
```

Questa collezione rende interrogabile lo storico delle squadre e dei compagni senza array crescenti nel profilo.

### Snapshot nei match

Ogni match conserva:

```ts
interface MatchTeamSnapshot {
  teamId: string;
  teamName: string;
  members: Array<{
    userId: string | null;
    legacyPlayerId: string | null;
    displayName: string;
  }>;
}
```

Il risultato continua a riferirsi alla formazione registrata al momento della generazione del calendario, anche se la squadra cambia successivamente.

### Statistiche partita

Nel documento match:

```ts
interface TeamMatchStats {
  cupsRemaining: number;
  players: Array<{
    participantId: string;
    cupsHit: number;
    cupsDefended: number;
  }>;
}
```

`participantId` identifica il partecipante dello snapshot. Per utenti moderni coincide con UID; per legacy usa un identificatore prefissato e immutabile.

Una sottocollezione o collezione `statEvents` registra contributi immutabili e revisionabili per match, partecipante e versione risultato. Gli aggregati in `users.stats` sono una cache ricostruibile.

## Flussi

### Registrazione e accesso

1. L'utente usa email/password oppure Google.
2. Il profilo Firestore viene creato con email e provider verificati da Auth.
3. Se `onboardingCompleted` è falso, viene mostrata la scelta `player`/`viewer`.
4. L'utente conferma username, tipo e foto opzionale.
5. Il sistema apre la dashboard coerente con il tipo scelto.

La scelta non viene riproposta agli accessi successivi.

### Password

L'opzione "Cambia password" è mostrata solo se l'account include il provider password. Richiede ri-autenticazione recente. Per account solo Google viene mostrato che la password è gestita da Google.

### Creazione squadra

Precondizioni:

- utente `player`;
- nessuna squadra attiva;
- nessuna richiesta pendente.

La Function valida nome, unicità normalizzata, immagine e precondizioni; crea squadra `recruiting`, membership e `activeTeamId` in una transazione.

### Ricerca e richiesta

La ricerca mostra solo squadre `recruiting`. Una richiesta viene creata tramite Function. Il proprietario vede una notifica e una pagina richieste con informazioni sufficienti a decidere.

### Accettazione

Una transazione:

- verifica che squadra e candidato siano ancora disponibili;
- aggiunge il candidato;
- imposta `complete`;
- crea membership;
- aggiorna `activeTeamId`;
- accetta la richiesta selezionata;
- annulla le altre richieste pendenti del candidato e quelle della squadra.

### Uscita

- Membro non proprietario: viene rimosso; la squadra torna `recruiting`.
- Proprietario con compagno: la proprietà passa al compagno; la squadra torna `recruiting`.
- Ultimo membro:
  - eliminazione definitiva se la squadra non è mai stata usata;
  - archiviazione se `usedInCompetition` è vero.

Ogni uscita chiude la membership e mantiene lo storico.

### Cancellazione

Richiede conferma esplicita:

- squadra mai usata: cancellazione di documenti e immagine;
- squadra usata: archiviazione;
- la Function impedisce perdita di riferimenti storici.

## Risultati e Statistiche

### Limiti

- gironi: 6 bicchieri iniziali per squadra;
- `shotout` e `knockout`: 10 bicchieri iniziali per squadra.

Il limite deriva dalla fase del match e dalla configurazione autorevole della competizione, non da un valore inviato liberamente dal client.

### Bicchieri centrati

Per ogni squadra:

```text
totale centrati = bicchieri iniziali avversari - bicchieri rimasti avversari
```

La somma dei valori dei due giocatori deve coincidere esattamente con il totale calcolato.

### Bicchieri difesi

Una difesa è registrata quando un giocatore rimuove il bicchiere mentre la pallina sta per entrare. È una statistica distinta dai bicchieri rimasti.

Per ogni squadra:

- ogni valore è intero e non negativo;
- la somma delle difese dei due giocatori è compresa tra zero e il limite della fase;
- il client mostra il residuo disponibile durante l'inserimento.

### Vittorie

Una vittoria di squadra incrementa `matchesWon` per entrambi i partecipanti dello snapshot moderno. I profili legacy conservano statistiche storiche separabili fino al collegamento.

### Correzione risultato

Ogni salvataggio usa una versione. La Function:

1. valida risultato e statistiche;
2. rimuove o invalida gli eventi della versione precedente;
3. scrive i nuovi eventi;
4. aggiorna match e avanzamento torneo;
5. ricalcola gli aggregati dei partecipanti coinvolti.

L'operazione è idempotente e non duplica conteggi.

## Interfaccia

### Navigazione

Voci principali:

- Overview torneo;
- Calendario;
- Classifiche;
- Squadra Fanta;
- Punteggi Fanta;
- La mia squadra, solo per `player`;
- Profilo;
- Impostazioni;
- Help;
- Admin, solo per admin.

### Profilo

Mostra foto, username, tipo, vittorie, bicchieri centrati, bicchieri difesi, squadre storiche e compagni. I dati sensibili non vengono esposti pubblicamente oltre il necessario.

### La mia squadra

- Senza squadra: scelta primaria "Crea squadra" e alternativa "Cerca squadra".
- `recruiting` proprietario: stato posto libero, richieste e azioni.
- `recruiting` membro: stato della squadra e uscita.
- `complete`: entrambi i membri, stato di ammissione alla lista e azioni consentite.
- `archived`: visibile solo nello storico.

### Impostazioni

- username;
- foto profilo;
- cambio password se disponibile;
- tipo di partecipazione;
- spiegazione inline degli impedimenti;
- conferme per operazioni con impatto.

### Help

La guida breve contiene:

1. registrazione e accesso;
2. scelta Giocatore o Visitatore;
3. completamento e modifica profilo;
4. collegamento a un giocatore già esistente;
5. creazione di una squadra;
6. ricerca e richiesta di ingresso;
7. accettazione o rifiuto delle richieste;
8. uscita, proprietà, cancellazione e archiviazione;
9. creazione e gestione della squadra Fanta;
10. consultazione di torneo, calendario e classifiche;
11. inserimento risultati per marker/admin;
12. significato e calcolo delle statistiche;
13. impostazioni, password e cambio tipo;
14. risoluzione dei problemi più comuni.

La guida è raggiungibile dal menu e tramite collegamenti contestuali nei flussi complessi.

## Principi UX

La UI applica:

- visibilità dello stato tramite badge, conteggi, progressi e feedback;
- linguaggio vicino al dominio beer pong;
- controllo utente e reversibilità dove possibile;
- coerenza di termini, componenti e azioni;
- prevenzione degli errori tramite precondizioni e conferme;
- riconoscimento anziché memoria, mostrando regole e limiti nel contesto;
- efficienza tramite percorsi brevi e valori residui calcolati;
- design essenziale e gerarchia visiva;
- errori in italiano, specifici e risolvibili;
- documentazione e Help contestuale.

Le regole d'oro vengono applicate con coerenza, scorciatoie per utenti esperti, feedback informativo, dialoghi con chiusura chiara, prevenzione degli errori, facile annullamento, controllo interno e riduzione del carico di memoria.

## Gestione Immagini

- Storage paths:
  - `users/{uid}/profile/{fileName}`;
  - `teams/{teamId}/logo/{fileName}`.
- Formati consentiti: JPEG, PNG e WebP.
- Limite: 5 MB in upload, compressione client e output massimo 1024 px.
- Solo il proprietario può scrivere la propria foto.
- Solo il proprietario della squadra può scrivere l'immagine della squadra attiva.
- Il database conserva solo URL e metadati, non Data URL.

## Cloud Functions

Functions callable previste:

- `completeUserOnboarding`;
- `updateParticipationType`;
- `requestLegacyPlayerLink`;
- `reviewLegacyPlayerLink`;
- `correctLegacyPlayerLink`;
- `createTeam`;
- `requestTeamJoin`;
- `cancelTeamJoinRequest`;
- `resolveTeamJoinRequest`;
- `leaveTeam`;
- `deleteOrArchiveTeam`;
- `updateTeamIdentity`;
- `saveMatchResultWithStats`;
- `rebuildUserStats`.

Ogni Function:

- richiede Auth;
- carica il profilo autorevole;
- valida ruolo e tipo;
- usa transazioni o batch;
- restituisce codici errore applicativi stabili;
- scrive audit metadata per operazioni amministrative o risultati.

## Regole Firestore e Storage

- Lettura torneo e squadre complete: pubblica dove già previsto.
- Profili: lettura limitata ai campi pubblici; email e provider non devono essere esposti nella lista utenti ordinaria.
- Scritture dirette a campi derivati, membership, richieste risolte, statistiche e squadre: negate.
- Mutazioni sensibili: solo Admin SDK nelle Functions.
- L'utente può aggiornare direttamente solo campi esplicitamente sicuri, oppure tutto passa da Functions per uniformità.
- Le regole testano proprietà, immutabilità dei ruoli e accesso Storage.

Per evitare esposizione dell'email, la UI pubblica usa proiezioni `publicProfiles/{uid}` oppure legge profili completi solo dove autorizzato. La scelta raccomandata è `publicProfiles`, mantenuta dalle Functions.

## Refactoring

### `App.tsx`

Diventa una shell sottile:

- bootstrap dati globali;
- scelta layout pubblico/autenticato/onboarding;
- navigazione;
- boundary di feedback.

Stato e azioni vengono spostati in hook di feature:

- `useCompetitionData`;
- `useTournamentAdmin`;
- `useMatchResults`;
- `useFantasyRoster`;
- `useTeamManagement`;
- `useUserSettings`.

### Servizi

`tournamentService.ts` viene suddiviso in:

- `repositories/competitionRepository.ts`;
- `repositories/matchRepository.ts`;
- `repositories/playerRepository.ts`;
- `repositories/teamRepository.ts`;
- `repositories/userRepository.ts`;
- `services/competitionCommands.ts`;
- `services/matchCommands.ts`;
- `services/fantasyCommands.ts`;
- `mappers/*`.

I nuovi domini usano repository di lettura e client Functions separati.

### Logica torneo

`utils/tournament.ts` viene suddiviso senza cambiare comportamento:

- `domain/tournament/settings.ts`;
- `domain/tournament/groups.ts`;
- `domain/tournament/standings.ts`;
- `domain/tournament/shotout.ts`;
- `domain/tournament/knockout.ts`;
- `domain/tournament/progression.ts`;
- `domain/tournament/validation.ts`.

Prima dello spostamento vengono aggiunti test di caratterizzazione.

### Admin

`AdminTabContent.tsx` viene separato in pagine:

- `CompetitionAdminPage`;
- `ProgressAdminPage`;
- `GroupDrawAdminPage`;
- `LegacyPlayersAdminPage`;
- `TeamsAdminPage`;
- `UsersAdminPage`;
- `LegacyLinkRequestsAdminPage`.

### CSS

Gli stili vengono suddivisi per:

- tokens e reset;
- shell e navigazione;
- componenti condivisi;
- feature;
- responsive.

La palette esistente resta la fonte visiva; non viene introdotto un nuovo tema.

## Errori e Feedback

I codici Functions vengono mappati a messaggi italiani:

- `team/already-member`;
- `team/request-already-pending`;
- `team/full`;
- `team/not-owner`;
- `team/used-in-competition`;
- `profile/must-leave-team`;
- `profile/legacy-already-linked`;
- `match/stats-total-mismatch`;
- `match/defenses-over-limit`;
- `match/invalid-participant`.

Il client mostra:

- errore vicino al campo quando locale;
- banner o toast per operazioni globali;
- stato `busy` circoscritto all'azione;
- conferma finale con esito e prossimo stato.

## Test

### Unit test

- normalizzazioni e validazioni profilo;
- invarianti squadra;
- limiti e somme statistiche;
- mapping errori;
- tutta la logica torneo prima e dopo il refactoring.

### Test Functions con emulatori

- concorrenza su due accettazioni;
- doppia richiesta;
- candidato già entrato altrove;
- trasferimento proprietà;
- eliminazione contro archiviazione;
- cambio a viewer bloccato;
- correzione risultato senza doppio conteggio;
- autorizzazioni marker/admin.

### Test Rules

- utenti non possono modificare statistiche, ruoli o `activeTeamId`;
- owner/non-owner sulle immagini;
- privacy email;
- letture pubbliche previste;
- scritture dirette negate.

### Test UI

- onboarding email e Google;
- dashboard player/viewer;
- creazione e ricerca squadra;
- richieste;
- impostazioni e impedimenti;
- form risultato con residui e messaggi;
- Help e navigazione responsive.

### Verifica finale

- `npm test`;
- `npm run build`;
- test emulatori;
- verifica manuale nel browser desktop e mobile;
- controllo accessibilità tastiera, focus, label e contrasto;
- bundle analizzato e feature amministrative caricate in modo differito se necessario.

## Migrazione

1. Aggiungere nuovi campi ai profili esistenti con valori compatibili.
2. Mantenere lettura del vecchio `role` fino al completamento della migrazione.
3. Estendere `players` con stato collegamento senza cancellare record.
4. Migrare squadre esistenti a snapshot legacy e `usedInCompetition`.
5. Non creare automaticamente account Auth per giocatori legacy.
6. Consentire agli admin di risolvere collegamenti e casi ambigui.
7. Rigenerare gli aggregati statistici solo per match che possiedono dati individuali; i risultati storici senza dettaglio non inventano statistiche.

## Criteri di Accettazione

- Registrazione e login funzionano con email/password e Google.
- Il primo accesso richiede username e tipo `player`/`viewer`.
- Il tipo è modificabile e il cambio a viewer è bloccato con squadra attiva.
- Il profilo mostra foto, vittorie, bicchieri centrati, bicchieri difesi e storico.
- Un account può richiedere il collegamento a un giocatore legacy e un admin può correggerlo.
- Un player senza squadra può creare o cercare una squadra.
- Il proprietario può accettare o rifiutare richieste.
- Nessun utente può avere più di una squadra attiva.
- Solo squadre complete compaiono nella lista Fantabeer Pong.
- Uscita, trasferimento proprietà, cancellazione e archiviazione rispettano lo storico.
- Risultati e statistiche rispettano limiti 6/10 e somme approvate.
- Correggere un risultato non duplica statistiche.
- Viewer e player possono entrambi usare il Fanta.
- Help documenta tutti i flussi principali.
- Le mutazioni sensibili sono protette da Cloud Functions e Rules.
- I grandi file vengono separati con test di comportamento e senza regressioni del torneo.

## Vincoli Operativi

Il deploy delle Cloud Functions richiede che Functions e Storage siano abilitati nel progetto Firebase; in produzione può essere necessario il piano Blaze. La directory di lavoro fornita non contiene `.git`, quindi questa specifica non può essere committata finché il progetto non viene inizializzato o aperto dal repository corretto.
