# Movie Poster Collage Studio (`psychic-spork`)

Web app **personale, 100% client-side** per raccogliere liste di film (testo libero o batch multi-riga con skip riprendibile), selezionare locandine ad alta risoluzione tramite **TMDB API (BYOK)** — oppure da file locali / URL pubblici — personalizzare una griglia a livello globale, per singolo slot e con CSS custom, ed esportare il collage finale in **PNG lossless**.

## Stato del progetto

Fase corrente: **documentazione requisiti e piano di implementazione** (nessun codice applicativo ancora committato).

- [Requisiti funzionali e non funzionali](docs/requirements.md)
- [Piano di implementazione e architettura](docs/implementation-plan.md)

## Decisioni tecniche principali

- **Stack previsto:** React + TypeScript + Vite (SPA statica, zero backend).
- **API film/locandine:** TMDB (BYOK: API Key v3 o Bearer Token v4 salvati solo nel browser locale, mai inclusi nell'export JSON).
- **Storage ibrido:** `localStorage` (progetti, impostazioni, chiave BYOK) + **`IndexedDB`** (upload locali e cache API/anteprime con **pulizia manuale** dalla UI).
- **Export finale:** **PNG lossless** (niente WebP, nessuna compressione lossy).

## Attribuzione

> This product uses the TMDB API but is not endorsed or certified by TMDB.

L'interfaccia includerà il logo e la dicitura di attribuzione richiesti dai termini d'uso gratuiti non commerciali di TMDB.
