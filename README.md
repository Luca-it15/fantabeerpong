<p align="center">
  <img src="public/icon-192.png" width="104" alt="Logo Fanta Beer Pong">
</p>

<h1 align="center">Fanta Beer Pong</h1>

<p align="center"><strong>Il torneo al tavolo, il Fanta sul telefono.</strong></p>

<p align="center">
  <a href="#dentro-lapp">Dentro l’app</a> ·
  <a href="#setup-locale">Avvio locale</a> ·
  <a href="CONTRIBUTING.md">Contribuisci</a> ·
  <a href="ORIGINI.md">Origini</a>
</p>

Iscrivi la tua coppia, segui le partite e schiera cinque squadre reali nella tua formazione Fanta. Ogni risultato del torneo alimenta la classifica fantasy.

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

## Come è fatta

- **Interfaccia** in React e TypeScript, con layout per desktop e smartphone e supporto all’installazione come web app.
- **Regole del gioco** separate dall’interfaccia in `src/domain`, con logica per tornei, squadre, partite e formazione Fanta.
- **Servizi** in `src/services` e operazioni server in `functions`, per collegare le schermate ai profili, al calendario e ai risultati.
- **Build e test** con Vite e Vitest.

## Codice condiviso

La repository raccoglie i componenti pubblici e la documentazione del progetto.
Per avviare o distribuire l'app completa servono anche i file di integrazione e configurazione mantenuti nell'ambiente locale di deploy.

## Contributi, origini e licenza

La [guida ai contributi](CONTRIBUTING.md) spiega come usare issue, fork e pull request. Il documento [Origini](ORIGINI.md) racconta l’attribuzione del gioco al Caffe de la paix. Il codice è disponibile secondo la [licenza per uso non commerciale](LICENSE).
