# Redesign del flusso Squadra Fanta

## Obiettivo

Ridisegnare esclusivamente la struttura del Fanta Beer Pong per separare la composizione della squadra dalla consultazione della classifica e trasformare la creazione della squadra Fanta in un percorso guidato.

Il modello dati e le regole di gioco restano invariati:

- l'utente deve scegliere esattamente il numero di squadre configurato nella competizione, attualmente 5;
- una delle squadre selezionate deve essere nominata capitano;
- la squadra viene registrata solo tramite un salvataggio esplicito;
- il mercato chiuso continua a impedire modifiche e cancellazioni.

## Navigazione

Il menu laterale conterrà tre destinazioni Fanta distinte:

1. `Squadra Fanta`: creazione e modifica della propria squadra;
2. `Classifica Fanta`: consultazione della classifica e delle scelte dei partecipanti;
3. `Punteggi Fanta`: regole di assegnazione dei punti.

La classifica non comparirà più sotto il modulo di composizione della squadra.

## Struttura del wizard

`Squadra Fanta` mostrerà una sola fase alla volta, con uno stepper orizzontale sempre visibile:

1. Squadre
2. Capitano
3. Conferma

Ogni fase mostra:

- posizione corrente, per esempio `Fase 1 di 3`;
- titolo e istruzione breve;
- contenuto relativo alla sola decisione corrente;
- azioni `Indietro` e `Continua`, quando applicabili;
- stato della bozza.

Lo stepper distingue chiaramente:

- fase corrente;
- fase completata;
- fase non ancora accessibile.

Le fasi completate sono cliccabili e possono essere riaperte per modificare la bozza.

## Fase 1: scelta delle squadre

La fase mostra soltanto le squadre disponibili e il contatore `n/5 selezionate`, dove il limite deriva da `competition.maxFantasyTeams`.

Comportamento:

- una card selezionata è riconoscibile tramite colore, bordo, icona e testo, senza affidarsi al solo colore;
- una seconda pressione deseleziona la squadra;
- non è possibile superare il limite configurato;
- `Continua` è disabilitato finché non è stato selezionato il numero esatto di squadre;
- la fase Capitano rimane bloccata finché la selezione non è completa.

Se una modifica alla selezione rimuove la squadra nominata capitano, il capitano viene azzerato e le fasi successive tornano incomplete.

## Fase 2: nomina del capitano

La fase mostra soltanto le squadre selezionate nella fase precedente.

Il capitano viene scelto direttamente tramite card selezionabile o radio button. Il trascinamento orizzontale e il concetto di “ultima squadra nell'ordine” vengono rimossi dall'interfaccia.

Comportamento:

- può essere selezionata una sola squadra;
- la selezione è indicata con stella, testo `Capitano` e stato del controllo;
- `Continua` è disabilitato finché non viene scelto un capitano;
- la fase Conferma rimane bloccata finché il capitano non è stato scelto.

La rappresentazione persistita resta compatibile con il sistema attuale: al salvataggio l'array delle squadre viene costruito in modo che il capitano sia l'ultimo elemento e `captainTeamId` contenga il suo identificativo.

## Fase 3: conferma

La fase presenta un riepilogo leggibile:

- elenco delle squadre selezionate;
- capitano evidenziato;
- stato del mercato;
- stato del salvataggio.

Lo stepper o azioni esplicite permettono di tornare a Squadre o Capitano per effettuare modifiche.

`Salva squadra` è l'unica azione che persiste la bozza. Dopo il salvataggio:

- viene mostrato un messaggio di successo;
- la bozza corrente diventa lo stato salvato di riferimento;
- l'indicatore di modifiche non salvate scompare.

## Bozza e modifiche non salvate

La navigazione tra le tre fasi modifica soltanto una bozza locale. `Continua` non salva dati.

La bozza viene confrontata con l'ultima squadra salvata:

- se coincidono, viene mostrato uno stato neutro o positivo, per esempio `Squadra salvata`;
- se differiscono, viene mostrato in modo persistente `Modifiche non salvate. Salva per renderle definitive.`;
- dopo un nuovo salvataggio, il confronto torna pulito.

Il confronto considera:

- insieme delle squadre selezionate;
- capitano selezionato.

L'ordine delle squadre non capitano non rappresenta una modifica significativa.

## Protezione dall'uscita

Quando esistono modifiche non salvate:

- il passaggio a un'altra voce del menu richiede conferma;
- la chiusura o il ricaricamento della pagina attiva la protezione standard del browser;
- restare nel wizard e spostarsi tra le sue fasi non richiede conferma.

Il messaggio applicativo sarà:

`Hai modifiche non salvate. Vuoi uscire e perderle?`

Annullando, l'utente resta nella fase corrente con la bozza intatta. Confermando, la bozza viene scartata e la navigazione continua.

## Mercato chiuso

Con mercato chiuso:

- il wizard presenta la squadra salvata in sola lettura;
- selezione, nomina del capitano, salvataggio e cancellazione sono disabilitati;
- il messaggio di stato spiega che la squadra non è più modificabile;
- le fasi restano navigabili per consultare le scelte.

## Cancellazione

L'azione `Cancellati dal Fanta` resta disponibile solo quando esiste una squadra salvata e il mercato è aperto.

Essendo un'azione distruttiva:

- non compete visivamente con l'azione primaria di salvataggio;
- richiede la conferma già prevista;
- dopo la cancellazione azzera stato salvato e bozza e riporta il wizard alla fase Squadre.

## Classifica Fanta

La nuova sezione `Classifica Fanta` contiene la classifica precedentemente inclusa in `FantasyTabContent`.

Mostra:

- posizione;
- nome del partecipante;
- squadre scelte;
- capitano chiaramente identificato;
- punti;
- evidenziazione della riga dell'utente corrente.

Gli stati vuoti e di caricamento sono specifici della classifica e non interferiscono con il wizard.

## Applicazione delle euristiche di Nielsen

1. Visibilità dello stato: fase corrente, progresso, numero di squadre, capitano e stato del salvataggio sono sempre espliciti.
2. Corrispondenza con il mondo reale: il flusso segue le decisioni naturali `scegli`, `nomina`, `conferma`.
3. Controllo e libertà: l'utente può tornare alle fasi completate e annullare l'uscita con modifiche pendenti.
4. Coerenza e standard: stepper, pulsanti Indietro/Continua, radio selection e conferma finale seguono modelli comuni.
5. Prevenzione degli errori: avanzamento bloccato finché la fase è incompleta e uscita protetta.
6. Riconoscimento anziché memoria: riepilogo, selezioni e capitano restano visibili senza richiedere di ricordare scelte precedenti.
7. Flessibilità ed efficienza: le fasi completate sono raggiungibili direttamente dallo stepper.
8. Design essenziale: una sola attività per schermata e classifica separata.
9. Gestione degli errori: messaggi specifici indicano cosa manca o perché il salvataggio non è disponibile.
10. Aiuto contestuale: ogni fase contiene un'istruzione breve relativa all'azione richiesta.

## Applicazione delle sette regole d'oro

Il redesign applica le sette regole richieste come segue:

1. Coerenza: stessi controlli e stesse etichette in tutto il percorso.
2. Scorciatoie: accesso diretto alle fasi già completate.
3. Feedback informativo: ogni selezione, avanzamento e salvataggio produce un riscontro visibile.
4. Chiusura: la fase Conferma conclude chiaramente il percorso con un salvataggio esplicito.
5. Prevenzione e gestione semplice degli errori: vincoli progressivi e messaggi azionabili.
6. Reversibilità: le scelte della bozza possono essere modificate prima del salvataggio.
7. Controllo dell'utente e riduzione del carico di memoria: nessun salvataggio implicito e riepilogo completo prima della conferma.

## Componenti e responsabilità

La struttura consigliata separa:

- contenitore del wizard e gestione della fase;
- stepper;
- selezione squadre;
- selezione capitano;
- riepilogo e salvataggio;
- indicatore di modifiche non salvate;
- pagina Classifica Fanta.

`App` mantiene i dati condivisi e le operazioni di persistenza, ma la logica di navigazione del wizard e il confronto bozza/salvato devono essere isolati in funzioni pure o in un componente dedicato e testabile.

## Criteri di verifica

I test devono dimostrare che:

- il wizard parte dalla fase Squadre;
- Capitano è inaccessibile con una selezione incompleta;
- Conferma è inaccessibile senza capitano;
- le fasi completate possono essere riaperte;
- cambiare squadra o capitano imposta lo stato non salvato;
- salvare riallinea bozza e stato persistito;
- il capitano viene serializzato in modo compatibile con il formato attuale;
- rimuovere il capitano dalla selezione lo azzera;
- la navigazione esterna chiede conferma solo con modifiche pendenti;
- il mercato chiuso rende il wizard in sola lettura;
- la classifica appare soltanto nella nuova sezione;
- il flusso è utilizzabile da tastiera e comunica correttamente stato e selezione alle tecnologie assistive.

## Fuori ambito

- modifiche alle formule di punteggio;
- modifiche al modello Firestore;
- modifiche alle regole del torneo;
- redesign generale dell'applicazione;
- salvataggio automatico della bozza;
- persistenza della bozza dopo chiusura o ricaricamento.
