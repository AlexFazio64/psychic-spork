# Piano di Implementazione — Movie Poster Collage Studio

Questo documento definisce l'architettura tecnica, lo schema di storage/cache, la suddivisione dei moduli, le fasi di sviluppo passo-passo e la strategia di verifica prima di iniziare a scrivere il codice.

Per i requisiti funzionali e i criteri di accettazione completi fare riferimento a [`requirements.md`](requirements.md).

---

## 1. Stack tecnico scelto

| Livello | Scelta | Motivazione |
|---|---|---|
| Framework UI | **React 19 + TypeScript** | Gestione pulita di editor a pannelli, coda batch, override per slot e contratti tipizzati |
| Build tool | **Vite** (`base: './'`) | Build veloce, zero backend, output statico in `dist/` facile da servire in locale o su GitHub Pages |
| Stili UI | **CSS Modules / CSS Custom Properties** | Zero runtime superfluo, tema scuro da studio fotografico e separazione netta rispetto al CSS custom dell'utente |
| Validazione schemi | **Zod** | Validazione rigorosa di `project.json` in import/export e delle risposte API TMDB essenziali |
| IndexedDB | **Wrapper nativo tipizzato** (o `idb`) | Zero dipendenze pesanti, gestione transazioni pulita e conteggio dimensione/pulizia per singolo object store |
| Export PNG lossless | **`html-to-image` (`toBlob` / `toPng`)** + fallback **Canvas 2D** | Fedeltà sul CSS custom in modalità DOM/SVG `foreignObject`, uscita esclusivamente **PNG lossless** (niente WebP/JPEG lossy) |
| Icone | **`lucide-react`** | Icone leggere, consistenti e accessibili |
| Test & qualità | **Vitest + Testing Library + TypeScript strict (`tsc --noEmit`)** | Copertura rapida della logica critica (dedup, fuzzy matching, auto-fit, cascata stili, storage, schema JSON) |

> **Nota dipendenze:** manterremo il set di pacchetti minimo e mirato (nessun backend, nessuna libreria di stato pesante finché `useReducer` + React Context bastano).

---

## 2. Architettura e struttura del repository

```text
psychic-spork/
├── docs/
│   ├── requirements.md
│   └── implementation-plan.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── styles/
    │   ├── tokens.css              # Design tokens UI editor
    │   └── app.css                 # Layout workspace a 3 pannelli
    ├── domain/
    │   ├── types.ts                # Modelli dati (Project, SlotItem, Style, BatchRow, ecc.)
    │   ├── schema.ts               # Validazione Zod per project.json e migrate()
    │   ├── search.ts               # Parsing "Titolo (Anno)", normalizzazione, fuzzy scoring, dedup
    │   ├── images.ts               # Classificazione aspect ratio, filtri lingua/textless, ordinamento
    │   ├── layout.ts               # Calcolo fixed-canvas, fixed-slot, auto-fit griglia
    │   ├── styles.ts               # Merge cascata default -> global -> override + scoping CSS custom
    │   └── batch.ts                # Macchina a stati coda batch (pending/skipped/confirmed/not_found/manual)
    ├── api/
    │   ├── tmdb.ts                 # Client TMDB BYOK (v3 key / v4 bearer), retry 429, concorrenza limitata
    │   └── rateLimiter.ts          # Coda controllata con backoff esponenziale
    ├── storage/
    │   ├── localStore.ts           # Persistenza localStorage (chiave BYOK separata, progetti, preferenze)
    │   ├── indexedDb.ts            # localAssets, apiCache, imageCache + statistiche + pulizia selettiva
    │   └── projectIo.ts            # Export/import JSON (leggero o autocontenuto con base64)
    ├── export/
    │   ├── preflight.ts            # Controllo CORS/disponibilità per ogni slot prima del render
    │   ├── exportPng.ts            # Render DOM/SVG foreignObject -> PNG lossless (+ fallback Canvas 2D)
    │   └── canvasFallback.ts       # Renderer Canvas 2D opzionale per collage senza CSS custom avanzato
    ├── state/
    │   └── studioContext.tsx       # State management centralizzato (useReducer + autosave debounced)
    ├── components/
    │   ├── TopBar.tsx              # Progetto attivo, zoom anteprima, azioni rapide, Export PNG, Impostazioni
    │   ├── LeftSidebar.tsx         # Ricerca singola, tab Batch con contatore skip, lista slot drag-and-drop
    │   ├── BatchPanel.tsx          # Input multi-riga, coda puntuale con filtri stato e tasti Conferma/Skip
    │   ├── CollageViewport.tsx     # Anteprima griglia live scalata + selezione slot + drag-and-drop swap
    │   ├── RightInspector.tsx      # Controlli griglia, stile globale, override singolo slot e tab CSS custom
    │   ├── ImagePickerModal.tsx    # Scelta multi-poster TMDB (filtri aspect ratio/lingua), upload locale, URL remoto
    │   ├── SettingsModal.tsx       # Chiave BYOK + test connessione, lingua, gestione storage & pulizia cache
    │   ├── ExportModal.tsx         # Scala PNG, pre-check CORS, dimensioni effettive px, download PNG lossless
    │   └── TmdbAttribution.tsx     # Dicitura e logo attribuzione TMDB
    └── tests/
        ├── search.test.ts
        ├── layout.test.ts
        ├── styles.test.ts
        ├── images.test.ts
        ├── batch.test.ts
        └── schema.test.ts
```

---

## 3. Dettaglio tecnico dei moduli critici

### 3.1 Client TMDB BYOK (`src/api/tmdb.ts`)
- Supporta entrambe le modalità di autenticazione TMDB:
  - **API Key v3:** passata come query param `?api_key=...`.
  - **Read Access Token v4 (consigliato):** header `Authorization: Bearer ...`.
- **Rilevamento/test connessione:** pulsante "Verifica chiave" che chiama `GET /3/configuration` e distingue chiaramente `401` (chiave/token non valido), errori di rete e `429` (rate limit).
- **Resilienza:** coda `rateLimiter` con concorrenza massima di 3–4 richieste simultanee per il batch e retry esponenziale rispettando l'eventuale header `Retry-After` su `HTTP 429`.
- **Isolamento sicurezza:** la chiave BYOK risiede solo in `localStorage` (`ps_tmdb_settings_v1`) e **non** viene mai serializzata nei file `project.json` esportati.

### 3.2 Ricerca multilingua, fuzzy matching e deduplicazione (`src/domain/search.ts`)
1. **Parsing query:** estrae eventuale anno finale tipo `Dune (2021)` o `Oldboy 2003` (mantenendo la query originale come fallback se non produce risultati).
2. **Interrogazione combinata:**
   - Query nella lingua UI primaria (es. `language=it-IT`).
   - Query secondaria in `en-US` (e se entrambi restituiscono 0 risultati, retry senza filtro anno).
   - Uso della cache `apiCache` in `IndexedDB` (chiave normalizzata `endpoint + params`, TTL 7 giorni).
3. **Deduplicazione per `tmdb.id`:** unisce le risposte preservando sia `title` localizzato (`it-IT`) sia `original_title`, `original_language`, `release_date`, `popularity`, `poster_path`, `backdrop_path`.
4. **Fuzzy scoring client-side:**
   - Normalizzazione (lowercase, rimozione accenti e punteggiatura superflua).
   - Punteggio combinato: exact match (su titolo tradotto o originale) > prefix/token overlap > distanza di somiglianza > corrispondenza anno (+bonus) > log popolarità come tie-breaker.
5. **Avviso duplicati in lista:** quando l'utente conferma un `tmdb.id` già presente in `project.items`, la UI evidenzia il duplicato e consente *Annulla* oppure *Aggiungi comunque*.

### 3.3 Coda batch con skip riprendibile (`src/domain/batch.ts`)
- Ogni riga non vuota incollata nel pannello batch crea un record `BatchRow` persistito nel progetto:
  - `id`, `rawQuery`, `parsedTitle`, `parsedYear`, `status` (`pending | skipped | confirmed | not_found | manual`), `candidatesCacheRef?`, `linkedSlotId?`, `lastError?`.
- L'utente avanza una riga alla volta scegliendo esattamente quale film (e quale locandina, oppure la prima suggerita modificabile dopo):
  - **Conferma** → crea/aggiorna lo slot nella griglia e passa al prossimo `pending`.
  - **Skippa per dopo** → imposta `status: "skipped"` (opzionalmente può inserire un placeholder visibile in griglia per riservare la posizione) e passa oltre.
  - **Risolvi manualmente** → apre direttamente i tab *Upload locale* / *URL remoto* e imposta `status: "manual"`.
- Filtri coda rapidi: `Tutti` / `Da scegliere` / `Saltati` / `Non trovati` / `Confermati`, con contatori live.

### 3.4 Selezione locandine & aspect ratio (`src/domain/images.ts` & `ImagePickerModal.tsx`)
- Endpoint: `GET /3/movie/{id}/images?include_image_language={primary},en,null` (con toggle *Includi tutte le lingue*).
- Unifica `posters` e `backdrops` etichettando ciascuna immagine con:
  - `category`: `poster` (`0.55 <= ar <= 0.80`, ~`2:3`), `backdrop` (`1.50 <= ar <= 2.00`, ~`16:9`), `square` (`0.85 <= ar <= 1.15`), `other`.
  - `aspectRatioLabel` formattato (es. `2:3`, `4:5`, `16:9`, o rapporto numerico `0.70`).
  - `isTextless`: `iso_639_1 === null`.
  - `resolution`: `width × height` nativo.
- **Anteprime leggere vs massima qualità:** griglia picker usa `w342`, anteprima collage usa `w500`/`w780` (o `original` tramite toggle qualità alta), **export PNG usa sempre `original`**.
- **Sorgenti alternative:**
  - **File locale:** file picker + drag-and-drop; lettura dimensioni reali via `createImageBitmap` / `Image`; salvataggio del `Blob` in `IndexedDB.localAssets`. Eventuali file `SVG` vengono renderizzati solo dentro `<img src="...">` (mai iniettati come SVG inline nel DOM).
  - **URL pubblico remoto:** verifica caricamento, lettura `naturalWidth`/`naturalHeight` e test preliminare CORS (`crossOrigin="anonymous"`) con badge di stato: `Export OK` oppure `Attenzione: CORS bloccato`.

### 3.5 Storage ibrido (`localStorage` + `IndexedDB`) e pulizia manuale cache
Per evitare il limite di ~5 MB di `localStorage` senza perdere semplicità:

| Store | Tecnologia | Contenuto | Pulibile da "Svuota cache"? |
|---|---|---|---|
| `ps_tmdb_settings_v1` | `localStorage` | Chiave/token BYOK, tipo auth, lingua primaria/secondaria, opzioni anteprima | **No** |
| `ps_projects_index_v1` & `ps_project_<id>_v1` | `localStorage` | Metadati progetti, lista slot, stati batch/skipped, stili, CSS custom | **No** |
| `localAssets` | `IndexedDB` | `Blob` immagini caricate localmente dall'utente (`id`, `mimeType`, `width`, `height`, `sizeBytes`, `createdAt`) | **No** (solo tramite "Rimuovi upload non usati" o Reset completo) |
| `apiCache` | `IndexedDB` | Risposte JSON TMDB (`/search/movie`, `/movie/{id}/images`, TTL 7 giorni ≤ 6 mesi) | **Sì** |
| `imageCache` | `IndexedDB` | Blob anteprime/locandine TMDB scaricate (chiave `url`, `sizeBytes`, `fetchedAt`, TTL 7 giorni) | **Sì** |

**Controlli esposti in `SettingsModal` → tab "Archivio e Cache":**
- Stima totale e quota browser via `navigator.storage.estimate()` + riepilogo reale record/MB per `apiCache`, `imageCache`, `localAssets`, `localStorage`.
- **Svuota cache API e anteprime** — cancella istantaneamente `apiCache` e `imageCache` senza toccare progetti, upload locali o chiave BYOK.
- **Pulisci upload locali non usati** — identifica i `localAssetId` non referenziati da alcun progetto salvato e li rimuove.
- **Reset completo** — azione protetta da doppia conferma per cancellare tutti i dati locali dell'app.

### 3.6 Motore griglia, cascata stili e CSS custom scoped (`src/domain/layout.ts` & `src/domain/styles.ts`)
- **Dimensionamento griglia:**
  - `fixed-canvas`: `canvasWidth × canvasHeight` fissi; le celle riempiono lo spazio disponibile sottraendo `outerPadding` e `gap`.
  - `fixed-slot`: `slotWidth × slotHeight` fissi (o larghezza + `slotAspectRatio`); le dimensioni totali del canvas si calcolano esattamente da `rows`, `columns`, `gap` e `outerPadding`.
  - `auto-fit`: dato `count` e `targetAspectRatio` (e opzionalmente `slotAspectRatio`), itera le possibili coppie `(cols, rows)` con `cols * rows >= count` minimizzando una funzione di costo che bilancia celle vuote e scarto rispetto all'aspect ratio target.
- **Cascata deterministica:**
  1. Valori default dell'app
  2. `globalStyle` (UI globale: padding, gap, background, bordi, radius, ombra, `object-fit`/`object-position`)
  3. `slot.styleOverride` (override parziale solo sulle proprietà modificate)
  4. `globalStyle.customCss` (scoped al container collage)
  5. `slot.customCss` (scoped a `[data-slot-id="<id>"]`)
- **Scoping CSS custom sicuro:**
  - Tutti i blocchi CSS vengono incapsulati dentro `@scope (.collage-root[data-collage-id="..."])` (con fallback prefisso selettore per compatibilità più ampia), evitando qualsiasi impatto sulla UI dell'editor.
  - Toggle rapido `Abilita CSS custom` per diagnosticare facilmente regole errate.
  - Elenco classi documentate direttamente accanto all'editor: `.collage-root`, `.collage-grid`, `.collage-slot`, `.collage-img`, `.collage-caption`.

### 3.7 Export PNG lossless (`src/export/`)
- **Solo formato PNG lossless** (MIME `image/png`, nessun WebP, nessuna compressione lossy JPEG).
- **Flusso di esportazione:**
  1. **Preflight CORS e integrità:** verifica tutte le immagini visibili; se un URL remoto fallisce CORS o 404, interrompe/avvisa elencando gli slot con link rapido per sostituire con file locale o escludere lo slot.
  2. **Check memoria/dimensioni Canvas:** calcola `targetW × targetH` (incluso fattore scala `1×` / `2×` / custom); avvisa prima del render se l'area supera una soglia di sicurezza del browser (es. lato > 8192 px o area > 64 MP).
  3. **Hydration sorgenti ad alta risoluzione:** risolve ogni immagine TMDB su `/t/p/original{file_path}` (scaricandola in `Blob` → `data:` URL con `crossOrigin="anonymous"` o riutilizzando cache valida) e ogni asset locale da `IndexedDB.localAssets`.
  4. **Render DOM offscreen (`html-to-image`):** monta una copia invisibile del collage a dimensioni reali (1:1 in pixel, senza lo zoom dell'anteprima), applica cascata di stili e CSS custom scoped, poi chiama `toBlob(..., { type: 'image/png', cacheBust: false })`.
  5. **Fallback Canvas 2D (`canvasFallback.ts`):** attivabile se il browser fallisce su SVG `foreignObject` per canvas molto grandi o se l'utente preferisce un render diretto quando non usa CSS custom avanzato.
  6. **Download file:** `nome-progetto-WxH.png` e rilascio immediato dei Blob URL temporanei.

---

## 4. Fasi di implementazione passo-passo

| Fase | Contenuto principale | Verifica di fine fase |
|---|---|---|
| **Fase 1 · Scaffold & Foundation** | Init Vite + React + TypeScript strict + Vitest; design tokens UI; tipi `src/domain/types.ts`, validazione Zod `schema.ts`, `localStore.ts` | `npm run typecheck`, `npm run test` (`schema.test.ts`), `npm run build` |
| **Fase 2 · IndexedDB, Cache & Settings BYOK** | `indexedDb.ts` (`localAssets`, `apiCache`, `imageCache`), statistiche spazio e pulizia manuale selettiva; `tmdb.ts` + `rateLimiter.ts`; `SettingsModal` (chiave BYOK + test + storage/cache) + attribuzione TMDB | Test unitari storage/cache mockato + verifica UI test chiave e svuota cache |
| **Fase 3 · Ricerca Free Text, Batch con Skip & Picker** | `search.ts` (parsing, query IT+EN, dedup, fuzzy scoring), `batch.ts` (macchina a stati riprendibile), `images.ts` (aspect ratio + textless), `LeftSidebar`, `BatchPanel`, `ImagePickerModal` (TMDB + upload locale + URL remoto) | Test unitari `search.test.ts`, `images.test.ts`, `batch.test.ts`; flusso batch + skip + ripresa manuale |
| **Fase 4 · Griglia, Stili Globali/Slot & CSS Custom** | `layout.ts` (`fixed-canvas`, `fixed-slot`, `auto-fit`), `styles.ts` (cascata + scoping CSS custom), `CollageViewport` (drag-and-drop swap), `RightInspector` (controlli UI base, reset override, editor CSS custom scoped) | Test unitari `layout.test.ts`, `styles.test.ts`; verifica isolamento CSS custom sull'editor |
| **Fase 5 · Export PNG Lossless & Import/Export JSON** | `preflight.ts` (CORS check), `exportPng.ts` (`html-to-image` PNG lossless), `canvasFallback.ts`, `ExportModal`, `projectIo.ts` (JSON leggero / autocontenuto senza chiave BYOK) | Verifica download PNG reale ad alta risoluzione, test CORS bloccato e round-trip JSON su storage pulito |
| **Fase 6 · Rifinitura & QA finale** | Gestione errori/empty state, scorciatoie tastiera, verifica responsive pannelli, controllo prestazioni su liste 40+ film, test end-to-end nel browser | `tsc --noEmit`, `vitest run`, `vite build` verdi e check visuale completo |

---

## 5. Rischi principali e mitigazioni

| Rischio | Impatto | Mitigazione |
|---|---|---|
| URL remoti di terze parti senza header CORS | Export PNG bloccato (*tainted canvas*) | Preflight CORS esplicito in `ExportModal` + badge nel picker + azione rapida per caricare il file localmente |
| Limite di ~5 MB su `localStorage` | Perdita salvataggio con immagini locali | Tutti i file binari vanno in `IndexedDB.localAssets`; `localStorage` ospita solo JSON leggero + riferimenti |
| Incompatibilità SVG `foreignObject` con CSS sperimentale | Differenze minime tra anteprima ed export | Avviso sintetico nella tab CSS custom + fallback `canvasFallback.ts` per layout standard |
| Dimensioni export eccessive (es. 10K+) | Crash tab o PNG vuoto su alcuni browser | Calcolo preventivo MP/lato massimo in `ExportModal` con avviso prima del render |
| Limite richieste TMDB (`HTTP 429`) | Ricerche batch interrotte | Coda concorrenza 3–4, `apiCache` in `IndexedDB`, retry esponenziale con `Retry-After` |
| Esposizione accidentale chiave BYOK | Condivisione chiave in backup JSON | Separazione fisica tra `ps_tmdb_settings_v1` e `project.json`; test automatico in `schema.test.ts` che garantisce l'assenza della chiave |
| Termini TMDB gratuiti | Violazione attribuzione o cache > 6 mesi | Logo/testo attribuzione sempre visibili + TTL cache massimo di 7 giorni |
