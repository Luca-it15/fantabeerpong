<p align="center">
  <img src="public/icon-192.png" width="104" alt="Logo Fanta Beer Pong">
</p>

<h1 align="center">Fanta Beer Pong</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Source%20Available%20%7C%20Non--Commercial-blue" alt="Source Available | Non-Commercial"></a>
</p>

> Il codice di Fanta Beer Pong è pubblicamente consultabile, modificabile e redistribuibile esclusivamente per finalità non commerciali. È vietata qualsiasi forma di monetizzazione diretta o indiretta, inclusa l'integrazione dell'app nelle quote di iscrizione o partecipazione ai tornei. [Leggi la licenza](LICENSE)

<p align="center"><strong>Il torneo al tavolo, il Fanta sul telefono.</strong></p>

<p align="center">
  <a href="https://github.com/Luca-it15/fantabeerpong/wiki"><strong>Wiki del progetto</strong></a> ·
  <a href="#dentro-lapp">Dentro l’app</a> ·
  <a href="#torneo-e-tavoli-in-diretta">Torneo</a> ·
  <a href="CONTRIBUTING.md">Contribuisci</a> ·
  <a href="#le-origini-del-fanta-beer-pong">Origini</a>
</p>

Iscrivi la tua coppia, segui le partite e schiera cinque squadre reali nella tua formazione Fanta. Ogni risultato del torneo alimenta la classifica del Fanta.

## Le origini del Fanta Beer Pong

Eravamo in trasferta a Siena per vedere un nostro amico in una partita molto sentita tra la BCL, la squadra di basket di Lucca in cui gioca, e la Mens Sana. Prima della partita ci siamo fermati a pranzo in un ristorante della città. Tra un piatto e l’altro, abbiamo cominciato a parlare del torneo di beer pong che si sarebbe tenuto al **Caffe de la paix**. Ci siamo chiesti come renderlo più coinvolgente, anche per chi quella sera avrebbe seguito le partite da bordo tavolo.

E se ognuno potesse scegliere le sue squadre preferite e seguirle per tutto il torneo? Da quella domanda è venuta fuori l’idea del **Fanta Beer Pong**. A tavola abbiamo immaginato una formazione composta da squadre vere, un capitano e una classifica che cambiasse con i risultati delle partite. Così ogni incontro poteva contare anche per chi, in quel momento, aveva già posato la pallina.

L’idea è nata a pranzo, pensando al torneo del Caffe de la paix. Salvo altre rivendicazioni, attribuiamo al bar l’origine sia del nome «Fanta Beer Pong» sia del gioco.

## Dentro l’app

| Sul campo | Nel Fanta |
| --- | --- |
| Crea la tua squadra e segui calendario, tavoli in gioco, risultati e tabellone. | Scegli cinque squadre, nomina il capitano e modifica la rosa finché il mercato è aperto. |
| Gli organizzatori preparano l’edizione, assegnano i tavoli e convalidano i risultati. | Cerca una formazione, trova la tua posizione e consulta le regole di punteggio. |

### Classifica Fanta

![Classifica Fanta con posizioni, capitani e punteggi di esempio](screenshots/classifica.png)

### Regole di punteggio

![Schermata dei punteggi con le regole del Fanta](screenshots/punteggi.png)

Le schermate mostrano l’interfaccia dell’app con dati dimostrativi.

### Torneo e tavoli in diretta

Il calendario mostra le partite in corso, i tavoli liberi e gli incontri conclusi.

![Calendario del torneo con i tavoli occupati e le schede delle partite](screenshots/torneo.png)

### Gestione dell’edizione

Dal pannello admin si seguono le iscrizioni, si simulano le edizioni e si organizzano calendario e sorteggio.

![Pannello di amministrazione con iscrizioni, simulazione e sorteggio](screenshots/gestione.png)

### Inserimento dei risultati

Chi gestisce il torneo può selezionare la squadra vincente e correggere un risultato già registrato.

![Schede per salvare il risultato di una partita live e modificare quello di una partita conclusa](screenshots/risultati.png)

## Come è fatta

- **Interfaccia** in React e TypeScript, con layout per desktop e smartphone e supporto all’installazione come web app.
- **Regole del gioco** separate dall’interfaccia in `src/domain`, con logica per tornei, squadre, partite e formazione Fanta.
- **Servizi** in `src/services`, per collegare le schermate ai profili, al calendario e ai risultati.
- **Build e test** con Vite e Vitest.

## Codice condiviso

La repository raccoglie i componenti pubblici e la documentazione del progetto.
Per avviare o distribuire l'app completa servono anche i file di integrazione e configurazione mantenuti nell'ambiente locale di deploy.

## Contributi, origini e licenza

La [guida ai contributi](CONTRIBUTING.md) spiega come usare issue, fork e pull request. Il codice è disponibile secondo la [licenza per uso non commerciale](LICENSE).
