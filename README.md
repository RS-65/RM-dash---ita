# Bank Dashboard · DEMO (IT)

Demo statica della cockpit CIB · FX Edition. Dati interamente fittizi.

## Pubblicare su GitHub Pages

1. Crea una nuova repository su GitHub (può essere **public** o **private**).
   - Nota: GitHub Pages sulle repo **private** richiede piano GitHub Pro / Team / Enterprise.
2. Carica nella root della repo **tutti** i file di questa cartella:
   - `index.html`
   - `app.js`
   - `data.js`
   - `infoDefinitions.js`
   - `.nojekyll`
   - `README.md`
3. Vai su **Settings → Pages**.
4. In *Source* seleziona:
   - Branch: `main` (o quello che usi)
   - Folder: `/ (root)`
5. Salva. Dopo ~1 minuto il sito sarà online a:
   `https://<tuo-username>.github.io/<nome-repo>/`

## File presenti

| File | Descrizione |
| --- | --- |
| `index.html` | Entry point della dashboard |
| `app.js` | Logica UI, KPI, grafici, chat agent |
| `data.js` | Dataset demo (3 RM, clienti FX fittizi) |
| `infoDefinitions.js` | Spiegazioni delle modali informative |
| `.nojekyll` | Disabilita il preprocessing Jekyll di Pages |

## Esecuzione in locale

Apri un terminale nella cartella ed esegui:

```bash
py -m http.server 8765
```

Poi vai su `http://localhost:8765/`.

> Nota: aprire `index.html` con doppio click **non funziona** perché il browser
> blocca i file `.js` caricati via `file://`. Serve un server HTTP locale.
