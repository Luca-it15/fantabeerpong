# Migrazione Profili e Squadre

## Prerequisiti

1. Abilitare Firebase Authentication con Email/Password e Google.
2. Abilitare Firestore, Storage e Cloud Functions.
3. Usare un progetto sul piano che consenta il deploy delle Functions.
4. Eseguire `npm install` nella root e nella cartella `functions`.

## Deploy

```powershell
npm run build
Push-Location functions
npm run build
Pop-Location
firebase deploy --only functions,firestore:rules,firestore:indexes,storage,hosting
```

## Ordine Migrazione

1. Pubblicare Functions, regole e indici.
2. Accedere con un account admin esistente.
3. Chiamare `backfillUserProfiles`.
4. Chiamare `backfillLegacyTeams`.
5. Controllare in Firestore utenti, squadre e riferimenti alle competizioni.
6. Invitare i giocatori a registrarsi e richiedere il collegamento al profilo storico.

Le migrazioni sono idempotenti: valorizzano i campi mancanti senza cancellare storico o documenti legacy.

## Dati Storici

I risultati precedenti senza dettaglio individuale restano validi, ma non generano statistiche inventate. Bicchieri centrati e difesi vengono conteggiati solo dai risultati salvati con il nuovo editor.
