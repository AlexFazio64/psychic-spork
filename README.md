# PosterGrid (`psychic-spork`)

Web app **personale, 100% client-side** per raccogliere liste di film (testo libero o batch multi-riga con skip riprendibile), selezionare locandine ad alta risoluzione tramite **TMDB API (BYOK)** — oppure da file locali / URL pubblici — personalizzare una griglia a livello globale, per singolo slot e con CSS custom (inclusi 25 font Google Fonts e `@import` di Google Fonts), ed esportare il collage finale in **PNG lossless**.

## Stato del progetto

Fase corrente: **PosterGrid** (React 19 + TypeScript + Vite), fruibile anche da **mobile in verticale** (minimo `320×450 px`, con avviso di rotazione su smartphone landscape) tramite header compatto a 1 riga con menu Hamburger (`☰`), bottom navigation (`Film` / `Anteprima` / `Editor`), anteprima **fullscreen** con pinch-to-zoom e pan isolati, controlli lista touch (`≥ 44px`, miniature `60×90 px`), maniglia drag dedicata, controlli numerici con range visibili e switch **`%` / `px`** proporzionale allo slot.

- [Requisiti funzionali e non funzionali](docs/requirements.md)
- [Piano di implementazione e architettura](docs/implementation-plan.md)
- **Pubblicazione GitHub Pages:** branch `gh-pages` → `https://alexfazio64.github.io/psychic-spork/` *(attivabile in Settings → Pages → Branch: `gh-pages`, folder `/ (root)`)*

## Avvio rapido in locale

```bash
npm install
npm run dev      # server di sviluppo
npm run test     # unit test (Vitest)
npx playwright install chromium   # una tantum
npm run test:e2e # test end-to-end (Playwright, Chromium, build + vite preview)
npm run build    # typecheck (tsc --noEmit) + build statica in dist/ (incluso .nojekyll)
```

> **Chiave API TMDB:** puoi richiederla gratuitamente su [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) (link diretto disponibile anche dentro l'app in **Impostazioni → TMDB API** e negli avvisi di ricerca/batch).

## Decisioni tecniche principali

- **Stack previsto:** React + TypeScript + Vite (SPA statica, zero backend).
- **API film/locandine:** TMDB (BYOK: API Key v3 o Bearer Token v4 salvati solo nel browser locale, mai inclusi nell'export JSON).
- **Storage ibrido:** `localStorage` (progetti, impostazioni, chiave BYOK) + **`IndexedDB`** (upload locali e cache API/anteprime con **pulizia manuale** dalla UI).
- **Export finale:** **PNG lossless** (niente WebP, nessuna compressione lossy).

## Attribuzione

> This product uses the TMDB API but is not endorsed or certified by TMDB.

L'interfaccia includerà il logo e la dicitura di attribuzione richiesti dai termini d'uso gratuiti non commerciali di TMDB.
