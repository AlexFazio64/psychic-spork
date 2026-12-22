# Specifica Requisiti — Movie Poster Collage Studio

## 1. Obiettivo e vincoli di progetto

Applicazione web **personale, 100% client-side** (nessun backend, nessun account) per creare una lista di film a partire da testo libero o incolla multi-riga, selezionare e scaricare le migliori locandine disponibili tramite API esterna, personalizzare in dettaglio una griglia (a livello globale, per singolo slot e con CSS custom) ed esportare il collage finale in **PNG lossless**.

### Vincoli e scelte confermate
- **Uso:** personale / non commerciale.
- **Architettura:** solo browser (SPA statica, zero backend).
- **Stack tecnico:** **React + TypeScript + Vite**.
- **Autenticazione API:** **BYOK** (*Bring Your Own Key*) — l'utente inserisce la propria chiave TMDB (API Key v3 o Read Access Token v4), salvata esclusivamente nel browser locale.
- **Persistenza:** `localStorage` per metadati/progetti/chiave BYOK + **`IndexedDB`** per asset locali e cache API/anteprime, con **pulizia manuale della cache** dalla UI + export/import del progetto in **JSON**.
- **Formato export collage:** **PNG lossless** (nessun WebP, nessuna compressione lossy; supporto anche a sfondo trasparente).
- **Attribuzione:** mostrare logo/dicitura richiesta dai termini gratuiti TMDB (*"This product uses the TMDB API but is not endorsed or certified by TMDB"*).

---

## 2. Requisiti Funzionali

### RF-1 · Configurazione API (BYOK) e preferenze
- Inserimento e salvataggio locale della chiave TMDB (supporto sia a `API Key v3` sia a `Bearer Token v4`, con campi mascherati e pulsante di **test connessione**).
- Lingua primaria di ricerca e visualizzazione titoli (default `it-IT`), con affiancamento alla lingua originale (`en-US` / `original_language`).
- Gestione esplicita di errori chiave invalida (`401`), limite richieste (`429` con retry/backoff esponenziale), errori di rete e modalità senza chiave (l'app resta pienamente utilizzabile con upload locali e URL remoti).

### RF-2 · Inserimento film (Free text singolo & Batch con skip)
- **Modalità singola:** barra di ricerca free text con parsing opzionale dell'anno (es. `Dune 2021`, `Oldboy (2003)`).
- **Modalità batch (multi-riga):** area di testo in cui incollare una lista di film (uno per riga, opzionalmente con anno). L'app interroga l'API tramite una coda controllata (concorrenza limitata).
- **Scelta puntuale con skip:** anche in modalità batch l'utente **non** subisce un abbinamento automatico cieco; ogni riga entra in una coda di selezione con stati espliciti:
  - `pending` — da esaminare
  - `skipped` — saltata temporaneamente dall'utente, **riprendibile in qualsiasi momento** da una vista/filtro "Saltati"
  - `confirmed` — film abbinato (e locandina selezionata)
  - `not_found` — nessun risultato TMDB (possibilità di riformulare la query, inserire un URL o caricare un file locale)
  - `manual` — risolta manualmente senza TMDB (file locale o URL pubblico)
- **Ricerca multilingua e deduplicazione:**
  - Combinazione di ricerca nella lingua utente (`it-IT`) e in inglese/originale (`en-US` / senza filtro lingua quando necessario) per intercettare sia titoli tradotti sia originali.
  - **Deduplicazione nei risultati:** merge per `tmdb_id` univoco, mostrando nella stessa scheda il titolo tradotto, il titolo originale (se diverso), anno, lingua originale, popolarità e miniatura.
  - **Ordinamento suggerimenti:** priorità a match esatti/più simili (fuzzy scoring client-side su `title` e `original_title`), corrispondenza anno e popolarità.
  - **Deduplicazione nella lista del collage:** avviso se lo stesso `tmdb_id` è già presente nella lista, lasciando all'utente la scelta tra ignorare o aggiungere volutamente un duplicato.

### RF-3 · Sorgenti locandine, scelta multipla e aspect ratio
- **TMDB multi-immagine (`GET /movie/{id}/images`):**
  - Recupero di tutte le immagini disponibili con `include_image_language` configurabile (es. `it`, `en`, `null`/textless, oppure tutte le lingue).
  - Filtro esplicito per **aspect ratio / categoria immagine**:
    - Poster verticali (`~2:3`, es. `0.55–0.80`)
    - Backdrop orizzontali (`~16:9`, es. `1.50–2.00`)
    - Quadrati (`~1:1`, es. `0.85–1.15`) e `altro`
    - Badge aspect ratio effettivo per ogni immagine (es. `2:3`, `4:5`, `16:9`, ecc.)
    - Filtro per lingua e opzione *solo senza testo (`textless` / `iso_639_1 == null`)*
  - Ordinamento per risoluzione nativa (larghezza×altezza), valutazione media o lingua.
  - **Massima risoluzione:** anteprime leggere nella UI (`w185`/`w342`), rendering finale ed export usando sempre la sorgente nativa **`original`** (`https://image.tmdb.org/t/p/original{file_path}`).
- **Sorgenti manuali (alternative o per film mancanti):**
  - **Upload file locale** (drag-and-drop o file picker: PNG, JPEG, WebP, GIF, SVG renderizzato solo via `<img>` per sicurezza) con lettura dimensioni e aspect ratio nativo.
  - **URL pubblico remoto** (`https://...`), con anteprima immediata e verifica preliminare CORS per segnalare se il server remoto blocca l'export.
- **Cambio locandina rapido:** cliccando qualsiasi slot è possibile cambiare locandina, aspect ratio o sorgente senza perdere gli override di stile dello slot.

### RF-4 · Gestione lista e slot della griglia
- Riordino degli slot via **drag-and-drop** (sia da lista laterale sia scambiando due slot direttamente nella griglia).
- Inserimento/rimozione/duplicazione di slot e gestione **slot vuoti/placeholder** (utile per griglie simmetriche o per le righe batch ancora `skipped`).
- Etichetta testuale opzionale (titolo / anno / testo libero) configurabile globalmente o per singolo slot.

### RF-5 · Griglia e personalizzazione stili (Globale + Slot + CSS Custom)
L'app applica una cascata deterministica di stile:

`Default app` → `Stile globale griglia` → `Override singolo slot` → `CSS custom globale` → `CSS custom slot`

#### Configurazione griglia e dimensioni
- **Modalità di dimensionamento** (mutuamente esclusive):
  1. **Canvas fisso (pixel):** l'utente imposta `L × H` del collage finale (con preset es. `1:1` 2048×2048, `16:9` 3840×2160, `9:16` 1080×1920, A4/A3); le celle si adattano dentro righe × colonne.
  2. **Slot fisso (pixel):** l'utente imposta la dimensione di ogni cella (es. `600×900` px) o larghezza + aspect ratio; la dimensione totale del collage si calcola automaticamente.
  3. **Auto-fit:** calcolo automatico di righe e colonne ottimali dato il numero di elementi e un **target aspect ratio** (griglia e/o slot), minimizzando le celle vuote.
- **Righe × colonne manuali** con indicazione in tempo reale di slot eccedenti o vuoti.
- **Aspect ratio dello slot** configurabile (es. `2:3`, `4:5`, `1:1`, `16:9`, `auto` dalla locandina, o valore numerico libero `W:H`).

#### Opzioni UI base (sia globali sia per singolo slot)
- **Spaziatura:** `padding` interno (uniforme o per lato T/R/B/L), `gap` orizzontale e verticale tra slot (globale), margine esterno del canvas.
- **Sfondo:** tinta unita, trasparente, gradiente lineare/radiale (globale o per slot), opzionale immagine di sfondo (locale/URL).
- **Bordi e forma:** spessore, stile (`solid`, `dashed`, ecc.), colore, `border-radius` (uniforme o per angolo).
- **Ombre ed effetti base:** `box-shadow`, opacità, eventuale scala/rotazione leggera.
- **Adattamento immagine (`object-fit`):** `cover`, `contain`, `fill`, più `object-position` / pan & zoom per inquadrare correttamente la locandina.
- **Reset override:** pulsante rapido per azzerare le personalizzazioni di un singolo slot e riportarlo ai valori globali.

#### CSS custom (avanzato)
- Editor **CSS custom globale** (applicato alle classi semantiche documentate nella UI: `.collage-root`, `.collage-grid`, `.collage-slot`, `.collage-img`, `.collage-caption`).
- Editor **CSS custom per singolo slot** (applicato solo al selettore dello slot `[data-slot-id="..."]`).
- **Isolamento/scoping** automatico affinché il CSS dell'utente non alteri mai l'interfaccia dell'editor.
- Toggle rapido per disabilitare temporaneamente il CSS custom in caso di errori di sintassi.

### RF-6 · Esportazione del collage (PNG lossless)
- Anteprima live scalata per adattarsi allo schermo + indicazione della risoluzione reale di export (`W × H px`).
- Esportazione diretta nel browser in formato **PNG lossless** (nessun WebP, nessuna perdita di qualità), con opzione fattore di scala (`1×`, `2×`, custom — entro i limiti di area Canvas del browser).
- Verifica preventiva delle immagini prima dell'export: se uno o più **URL remoti di terze parti** falliscono o bloccano CORS (*tainted canvas*), segnalazione precisa degli slot problematici con azione rapida (sostituisci con file locale o nascondi/salta slot).
- Rendering via **SVG `foreignObject` / DOM-to-image** (`html-to-image`) per rispettare fedelmente stili e CSS custom, con fallback **Canvas 2D** opzionale quando non si usano regole CSS custom avanzate o se emergono limiti del browser su canvas molto grandi.

### RF-7 · Persistenza locale, gestione cache ed Export/Import JSON
- **Auto-save in `localStorage`:** metadati progetti, lista film, stati batch/skipped, impostazioni griglia, stili, CSS custom e chiave BYOK.
- **Archivio e cache in `IndexedDB`:**
  - `localAssets`: immagini caricate da disco (persistono oltre il limite ~5 MB di `localStorage`).
  - `apiCache` e `imageCache`: cache opzionale delle risposte TMDB (con TTL ≤ 7 giorni, ampiamente sotto il limite TMDB di 6 mesi) e delle anteprime immagine per velocizzare riaperture e ricerche ripetute.
- **Gestione e pulizia manuale della cache (pannello Impostazioni / Storage):**
  - Visualizzazione spazio occupato stimato (`navigator.storage.estimate()`) e conteggio/dimensione per categoria (`Cache API/anteprime`, `Upload locali`, `Progetti`).
  - Pulsante **Svuota cache API e anteprime** (cancella solo `apiCache` e `imageCache`, **senza** toccare progetti, upload locali né chiave BYOK).
  - Pulsante **Rimuovi upload locali non usati** (elimina asset orfani non referenziati da alcun progetto).
  - Pulsante **Reset completo dati locali** (con doppia conferma, rimuove progetti, IndexedDB e chiave BYOK).
- **Export JSON del progetto:** download di un file `.json` versionato (`schemaVersion`) **senza mai includere la chiave API BYOK**, con scelta tra:
  - *Leggero* (solo ID/URL TMDB e metadati)
  - *Autocontenuto* (incorpora in Base64 le immagini caricate localmente, con stima peso file)
- **Import JSON del progetto:** validazione schema prima dell'importazione e scelta tra sostituire il progetto corrente o aggiungerne uno nuovo.
- **Più bozze / progetti:** creazione, rinomina, duplicazione ed eliminazione di progetti locali.

---

## 3. Requisiti Non Funzionali e Vincoli Tecnici

- **Zero backend / privacy:** la chiave API TMDB e i dati restano sul dispositivo dell'utente (nessun invio a server di terze parti oltre a `api.themoviedb.org`, `image.tmdb.org` ed eventuali URL remoti inseriti manualmente).
- **Rate limiting e resilienza:** debounce nella ricerca singola e coda a concorrenza limitata (es. 3–4 richieste parallele) nel batch, con retry esponenziale su `HTTP 429`.
- **Prestazioni:** thumbnail leggere (`w185`/`w342`) in ricerca e picker; risoluzione `original` riservata al rendering/export finale (o attivabile opzionalmente in anteprima).
- **Limiti noti da dichiarare in UI:**
  - **CORS su URL esterni:** server terzi privi di `Access-Control-Allow-Origin` possono impedire l'inclusione nell'export PNG client-side.
  - **CSS custom e SVG `foreignObject`:** proprietà sperimentali o risorse `@font-face` / `url()` esterne possono rendere in modo diverso rispetto a uno screenshot nativo.
  - **Dimensione massima Canvas del browser:** collage estremamente grandi (es. lati > 8192 px) dipendono dai limiti GPU/memoria del browser; la UI deve avvisare prima dell'export.
  - **TTL cache TMDB:** mantenere scadenza cache ≤ 6 mesi (default 7 giorni).
- **Sicurezza base:** evitare `innerHTML` non sanitizzato per titoli/note/query; renderizzare eventuali SVG caricati solo come sorgente `<img>` (mai inline nel DOM); isolare il CSS custom nel container del collage; escludere sempre la chiave BYOK dall'export JSON.

---

## 4. Bozza modello dati (`project.json`)

```json
{
  "schemaVersion": 1,
  "id": "proj_abc123",
  "name": "Preferiti anni '90",
  "updatedAt": "2026-12-22T15:00:00Z",
  "grid": {
    "sizingMode": "fixed-canvas",
    "columns": 5,
    "rows": 4,
    "autoFit": false,
    "canvasWidth": 3840,
    "canvasHeight": 2160,
    "slotWidth": 400,
    "slotHeight": 600,
    "targetAspectRatio": "16:9",
    "slotAspectRatio": "2:3"
  },
  "globalStyle": {
    "background": "#0f0f12",
    "outerPadding": { "top": 48, "right": 48, "bottom": 48, "left": 48 },
    "gapX": 16,
    "gapY": 16,
    "slotPadding": { "top": 0, "right": 0, "bottom": 0, "left": 0 },
    "border": { "width": 0, "style": "solid", "color": "#ffffff", "radius": 8 },
    "shadow": "none",
    "objectFit": "cover",
    "objectPosition": "50% 50%",
    "showCaption": false,
    "customCss": ""
  },
  "items": [
    {
      "slotId": "slot_01",
      "rawQuery": "Pulp Fiction",
      "status": "confirmed",
      "source": "tmdb",
      "tmdb": {
        "id": 680,
        "title": "Pulp Fiction",
        "originalTitle": "Pulp Fiction",
        "releaseYear": 1994,
        "originalLanguage": "en"
      },
      "image": {
        "kind": "tmdb",
        "category": "poster",
        "filePath": "/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg",
        "aspectRatio": 0.667,
        "width": 2000,
        "height": 3000,
        "language": "en",
        "url": "https://image.tmdb.org/t/p/original/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg"
      },
      "styleOverride": {
        "border": { "width": 3, "color": "#f5c518" }
      },
      "customCss": ""
    },
    {
      "slotId": "slot_02",
      "rawQuery": "In the Mood for Love",
      "status": "skipped",
      "source": null,
      "tmdb": null,
      "image": null,
      "styleOverride": {},
      "customCss": ""
    }
  ]
}
```

---

## 5. Criteri di accettazione (MVP)
- [ ] L'app funziona anche senza chiave TMDB tramite upload locale e URL pubblici remoti.
- [ ] Cercare un film italiano o inglese mostra una sola scheda deduplicata per `tmdb_id` con titolo tradotto e originale visibili.
- [ ] Incollando 15 titoli in batch è possibile confermare alcuni risultati, **skippare** gli ambigui e riprenderli successivamente senza perdere stato né ordine.
- [ ] È possibile filtrare le locandine per **aspect ratio** (es. `2:3` poster vs `16:9` backdrop), lingua/`textless` e vedere risoluzione nativa prima della selezione.
- [ ] Un override su singolo slot prevale sullo stile globale e si resetta in un clic; il CSS custom non altera mai la UI dell'editor.
- [ ] L'utente vede lo spazio occupato da `IndexedDB` e può **svuotare manualmente la cache API/anteprime** senza perdere progetti né immagini caricate localmente.
- [ ] L'export genera un file **PNG lossless** (nessun WebP) e segnala in anticipo eventuali slot bloccati da CORS.
- [ ] L'export JSON esclude sempre la chiave API TMDB e, reimportato su un browser pulito, ricostruisce lista, stati `skipped`, griglia e stili.
