import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CopyPlus,
  ExternalLink,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Shuffle,
  SlidersHorizontal,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { TMDB_API_SETTINGS_URL, buildTmdbImageUrl, getMovieRuntime, searchMovies } from '../api/tmdb.ts';
import { getBatchCounts } from '../domain/batch.ts';
import { DOMINANT_COLOR_ALGORITHMS, hslToSortScore } from '../domain/colorSort.ts';
import { extractDominantColorsBatch } from '../workers/imageWorkerClient.ts';
import {
  createDefaultSlotFilter,
  filterSlots,
  isSlotFilterActive,
  slotHasAnyOverride,
  type SlotFilterOptions,
  type SlotImageFilter,
  type SlotOverrideFilter,
  type SlotStatusFilter,
} from '../domain/slotFilter.ts';
import {
  sortSlots,
  type SlotSortDirection,
  type SlotSortKey,
} from '../domain/sortSlots.ts';
import {
  createEmptySlot,
  type DominantColorAlgorithm,
  type TmdbSearchCandidate,
} from '../domain/types.ts';
import {
  getEmptyPosterVariant,
  onEmptyPosterVariantChange,
} from '../storage/emptyPosterIcons.ts';
import { useStudio } from '../state/studioContext.tsx';
import { BatchPanel } from './BatchPanel.tsx';
import { EmptyPosterIcon } from './EmptyPosterIcon.tsx';
import { SafeThumbImage } from './SafeThumbImage.tsx';
import { TmdbAttribution } from './TmdbAttribution.tsx';

export type SidebarTab = 'search' | 'batch' | 'list';

interface SlotPositionInputProps {
  index: number;
  total: number;
  title: string;
  disabled: boolean;
  onCommit: (toIndex: number) => void;
}

function SlotPositionInput({ index, total, title, disabled, onCommit }: SlotPositionInputProps) {
  const [draft, setDraft] = useState(String(index + 1));

  useEffect(() => {
    setDraft(String(index + 1));
  }, [index]);

  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(index + 1));
      return;
    }
    const clamped = Math.max(1, Math.min(total, parsed));
    setDraft(String(clamped));
    if (clamped - 1 !== index) {
      onCommit(clamped - 1);
    }
  };

  return (
    <input
      type="number"
      className="no-spinners slot-pos-input"
      min={1}
      max={total}
      value={draft}
      disabled={disabled}
      title={disabled ? 'Disattiva i filtri per spostare' : 'Posizione nella lista (Invio per spostare)'}
      aria-label={`Posizione di ${title}`}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(index + 1));
          e.currentTarget.blur();
        }
      }}
    />
  );
}

interface LeftSidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onOpenSettings: () => void;
  scrollToSelectedNonce?: number;
}

interface PointerDragState {
  pointerId: number;
  fromIndex: number;
  slotId: string;
  startY: number;
  startScrollTop: number;
  offsetY: number;
  lastClientY: number;
  dropIndex: number;
  midpoints: number[];
}

export function LeftSidebar({
  tab,
  onTabChange,
  onOpenSettings,
  scrollToSelectedNonce = 0,
}: LeftSidebarProps) {
  const {
    state,
    localAssetUrls,
    dispatch,
    notify,
    openImagePickerForSlot,
    addPlaceholderSlot,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbSearchCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<SlotFilterOptions>(() => createDefaultSlotFilter());
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SlotSortKey>('release-year');
  const [sortDir, setSortDir] = useState<SlotSortDirection>('asc');
  const [sortColorAlgorithm, setSortColorAlgorithm] = useState<DominantColorAlgorithm>(
    () => state.project.globalStyle.background.ambientAlgorithm ?? 'balanced',
  );
  const [sortingBusy, setSortingBusy] = useState(false);
  const [, setIconVersion] = useState(0);

  useEffect(() => onEmptyPosterVariantChange(() => setIconVersion((v) => v + 1)), []);

  const [dragState, setDragState] = useState<{
    slotId: string;
    fromIndex: number;
    offsetY: number;
    dropIndex: number;
  } | null>(null);

  const panelBodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const filterDialogRef = useRef<HTMLDialogElement>(null);
  const activeDragRef = useRef<PointerDragState | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const lastHandledScrollNonceRef = useRef(0);

  const hasApiKey = state.settings.apiKey.trim().length > 0;
  const batchCounts = useMemo(
    () => getBatchCounts(state.project.batchQueue),
    [state.project.batchQueue],
  );
  const pendingOrSkipped = batchCounts.pending + batchCounts.skipped;

  const existingTmdbIds = useMemo(() => {
    const set = new Set<number>();
    for (const item of state.project.items) {
      if (item.tmdb?.id) set.add(item.tmdb.id);
    }
    return set;
  }, [state.project.items]);

  const filterActive = useMemo(() => isSlotFilterActive(listFilter), [listFilter]);
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (listFilter.query.trim().length > 0) count++;
    if (listFilter.status !== 'all') count++;
    if (listFilter.override !== 'all') count++;
    if (listFilter.imageKind !== 'all') count++;
    return count;
  }, [listFilter]);
  const filteredSlots = useMemo(
    () => filterSlots(state.project.items, listFilter),
    [state.project.items, listFilter],
  );

  useEffect(() => {
    const dialog = filterDialogRef.current;
    if (!dialog) return;
    if (filterModalOpen && !dialog.open) {
      dialog.showModal();
    } else if (!filterModalOpen && dialog.open) {
      dialog.close();
    }
  }, [filterModalOpen]);

  // Auto-scroll to the selected slot when returning to the Lista tab (#18)
  useEffect(() => {
    if (tab !== 'list') return;
    if (scrollToSelectedNonce === 0) return;
    if (scrollToSelectedNonce === lastHandledScrollNonceRef.current) return;
    if (!state.selectedSlotId) return;

    const rafId = requestAnimationFrame(() => {
      const scroller = panelBodyRef.current;
      const listEl = listRef.current;
      if (!scroller || !listEl) return;

      const safeId =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(state.selectedSlotId!)
          : state.selectedSlotId!.replace(/"/g, '\\"');
      const row = listEl.querySelector<HTMLElement>(`[data-slot-row-id="${safeId}"]`);
      if (!row) return;

      lastHandledScrollNonceRef.current = scrollToSelectedNonce;
      const scrollerRect = scroller.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      scroller.scrollTop += rowRect.top - scrollerRect.top;
    });

    return () => cancelAnimationFrame(rafId);
  }, [tab, scrollToSelectedNonce, state.selectedSlotId, filteredSlots.length]);

  const stopAutoScroll = () => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  };

  const computeDropIndex = (clientY: number, currentScrollTop: number): number => {
    const drag = activeDragRef.current;
    if (!drag) return 0;
    const adjustedY = clientY + (currentScrollTop - drag.startScrollTop);
    for (let i = 0; i < drag.midpoints.length; i++) {
      const mid = drag.midpoints[i];
      if (mid !== undefined && adjustedY < mid) {
        return i > drag.fromIndex ? i - 1 : i;
      }
    }
    return Math.max(0, drag.midpoints.length - 1);
  };

  const cancelPointerDrag = () => {
    stopAutoScroll();
    activeDragRef.current = null;
    document.documentElement.classList.remove('is-reordering-slots');
    setDragState(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeDragRef.current) {
        cancelPointerDrag();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      stopAutoScroll();
      document.documentElement.classList.remove('is-reordering-slots');
    };
  }, []);

  const startAutoScrollLoop = () => {
    const tick = () => {
      const drag = activeDragRef.current;
      const scroller = panelBodyRef.current;
      if (!drag || !scroller) {
        autoScrollRafRef.current = null;
        return;
      }
      const rect = scroller.getBoundingClientRect();
      const edge = 56;
      let speed = 0;
      if (drag.lastClientY < rect.top + edge) {
        speed = -Math.min(12, ((rect.top + edge - drag.lastClientY) / edge) * 10);
      } else if (drag.lastClientY > rect.bottom - edge) {
        speed = Math.min(12, ((drag.lastClientY - (rect.bottom - edge)) / edge) * 10);
      }

      if (speed !== 0) {
        const prevTop = scroller.scrollTop;
        scroller.scrollTop += speed;
        if (scroller.scrollTop !== prevTop) {
          const scrollDelta = scroller.scrollTop - drag.startScrollTop;
          const nextOffsetY = drag.lastClientY - drag.startY + scrollDelta;
          const nextDropIndex = computeDropIndex(drag.lastClientY, scroller.scrollTop);
          drag.offsetY = nextOffsetY;
          drag.dropIndex = nextDropIndex;
          setDragState({
            slotId: drag.slotId,
            fromIndex: drag.fromIndex,
            offsetY: nextOffsetY,
            dropIndex: nextDropIndex,
          });
        }
      }

      autoScrollRafRef.current = requestAnimationFrame(tick);
    };
    if (autoScrollRafRef.current === null) {
      autoScrollRafRef.current = requestAnimationFrame(tick);
    }
  };

  const handleHandlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    slotId: string,
    fromIndex: number,
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activeDragRef.current) return;

    const listEl = listRef.current;
    const scroller = panelBodyRef.current;
    if (!listEl || !scroller) return;

    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const rowNodes = Array.from(listEl.querySelectorAll<HTMLElement>('[data-reorder-item="true"]'));
    const midpoints = rowNodes.map((node) => {
      const r = node.getBoundingClientRect();
      return r.top + r.height / 2;
    });

    activeDragRef.current = {
      pointerId: e.pointerId,
      fromIndex,
      slotId,
      startY: e.clientY,
      startScrollTop: scroller.scrollTop,
      offsetY: 0,
      lastClientY: e.clientY,
      dropIndex: fromIndex,
      midpoints,
    };

    document.documentElement.classList.add('is-reordering-slots');
    setDragState({
      slotId,
      fromIndex,
      offsetY: 0,
      dropIndex: fromIndex,
    });
    startAutoScrollLoop();
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = activeDragRef.current;
    const scroller = panelBodyRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !scroller) return;

    e.preventDefault();
    drag.lastClientY = e.clientY;
    const scrollDelta = scroller.scrollTop - drag.startScrollTop;
    const offsetY = e.clientY - drag.startY + scrollDelta;
    const dropIndex = computeDropIndex(e.clientY, scroller.scrollTop);
    drag.offsetY = offsetY;
    drag.dropIndex = dropIndex;

    setDragState({
      slotId: drag.slotId,
      fromIndex: drag.fromIndex,
      offsetY,
      dropIndex,
    });
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const { fromIndex, dropIndex } = drag;
    cancelPointerDrag();

    if (!cancelled && dropIndex !== fromIndex) {
      dispatch({ type: 'MOVE_SLOT_TO_INDEX', fromIndex, toIndex: dropIndex });
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (!hasApiKey) {
      setSearchError('Inserisci prima la tua chiave API TMDB in Impostazioni.');
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const found = await searchMovies(trimmed, state.settings);
      setResults(found.slice(0, 20));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Errore durante la ricerca.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddMovie = (candidate: TmdbSearchCandidate, openPickerAfter: boolean) => {
    const posterUrl = candidate.posterPath
      ? buildTmdbImageUrl(candidate.posterPath, 'original')
      : null;

    const slot = {
      ...createEmptySlot(candidate.title, 'confirmed'),
      tmdb: {
        id: candidate.id,
        title: candidate.title,
        originalTitle: candidate.originalTitle,
        releaseYear: candidate.releaseYear,
        originalLanguage: candidate.originalLanguage,
        posterPath: candidate.posterPath,
        backdropPath: candidate.backdropPath,
      },
      image:
        posterUrl && candidate.posterPath
          ? {
              kind: 'tmdb' as const,
              category: 'poster' as const,
              filePath: candidate.posterPath,
              url: posterUrl,
              previewUrl: buildTmdbImageUrl(candidate.posterPath, 'w780'),
              width: 0,
              height: 0,
              aspectRatio: 2 / 3,
              language: candidate.originalLanguage,
            }
          : null,
    };

    dispatch({ type: 'ADD_SLOT', slot, select: true });
    if (openPickerAfter) {
      openImagePickerForSlot(slot.slotId, 'tmdb');
    }
  };

  const getMiniThumb = (slot: (typeof state.project.items)[number]): string | null => {
    if (!slot.image) return null;
    if (slot.image.kind === 'local') {
      return (slot.image.localAssetId && localAssetUrls[slot.image.localAssetId]) || null;
    }
    if (slot.image.kind === 'tmdb' && slot.image.filePath) {
      return buildTmdbImageUrl(slot.image.filePath, 'w185');
    }
    return slot.image.url || null;
  };

  const handleShuffleSlots = () => {
    if (state.project.items.length <= 1) return;
    dispatch({ type: 'SHUFFLE_SLOTS' });
    notify('Posizione degli slot mescolata. Usa "Ripristina ordine" per annullare.', 'info');
  };

  const handleSortSlots = async (
    keyOverride?: SlotSortKey,
    dirOverride?: SlotSortDirection,
    algoOverride?: DominantColorAlgorithm,
  ) => {
    const nextKey = keyOverride ?? sortKey;
    const nextDir = dirOverride ?? sortDir;
    const nextAlgo = algoOverride ?? sortColorAlgorithm;
    const items = state.project.items;
    if (items.length <= 1 || sortingBusy) return;

    setSortingBusy(true);
    try {
      let workingItems = items;
      let colorScores: Record<string, number | null> | undefined;

      if (nextKey === 'runtime') {
        const missingIds = Array.from(
          new Set(
            items
              .filter(
                (item) =>
                  item.tmdb &&
                  (item.tmdb.runtime === undefined || item.tmdb.runtime === null),
              )
              .map((item) => item.tmdb!.id),
          ),
        );

        if (missingIds.length > 0 && hasApiKey) {
          notify(`Recupero durata di ${missingIds.length} film da TMDB…`, 'info');
          const fetched: Record<number, number | null> = {};
          for (const id of missingIds) {
            try {
              fetched[id] = await getMovieRuntime(id, state.settings);
            } catch {
              fetched[id] = null;
            }
          }
          dispatch({ type: 'UPDATE_MOVIE_RUNTIMES', runtimes: fetched });
          workingItems = items.map((item) => {
            if (!item.tmdb || !(item.tmdb.id in fetched)) return item;
            return {
              ...item,
              tmdb: { ...item.tmdb, runtime: fetched[item.tmdb.id] ?? null },
            };
          });
        } else if (missingIds.length > 0 && !hasApiKey) {
          notify(
            'Chiave TMDB non configurata: i film senza durata salvata resteranno in fondo.',
            'warn',
          );
        }
      } else if (nextKey === 'dominant-color') {
        notify('Analisi colore dominante delle locandine…', 'info');
        colorScores = {};
        let missingImages = 0;
        let failedReads = 0;
        const entries: Array<{ slotId: string; src: string; fallbackSrc?: string; isLocal?: boolean }> = [];
        for (const item of items) {
          let src: string | null = null;
          let fallbackSrc: string | undefined;
          if (item.image?.kind === 'local') {
            src =
              (item.image.localAssetId && localAssetUrls[item.image.localAssetId]) ||
              item.image.embeddedDataUrl ||
              null;
          } else if (item.image?.kind === 'tmdb' && item.image.filePath) {
            src = buildTmdbImageUrl(item.image.filePath, 'w185');
            fallbackSrc = buildTmdbImageUrl(item.image.filePath, 'w342');
          } else if (item.image?.url) {
            src = item.image.url;
          }
          if (!src) {
            colorScores[item.slotId] = null;
            missingImages++;
            continue;
          }
          entries.push({
            slotId: item.slotId,
            src,
            fallbackSrc,
            isLocal: item.image?.kind === 'local',
          });
        }

        const results = await extractDominantColorsBatch(entries, 4, nextAlgo);
        for (const entry of entries) {
          const info = results[entry.slotId];
          if (!info) {
            colorScores[entry.slotId] = null;
            failedReads++;
          } else {
            colorScores[entry.slotId] = hslToSortScore(info);
          }
        }
        if (failedReads > 0) {
          const extra = missingImages > 0 ? `, ${missingImages} locandine senza immagine` : '';
          notify(
            `Ordinato per colore (${failedReads} immagini non leggibili dal sito esterno${extra} in fondo).`,
            'warn',
          );
        } else if (missingImages > 0) {
          notify(
            `Ordinato per colore (${missingImages} locandine senza immagine in fondo).`,
            'ok',
          );
        } else {
          notify('Lista ordinata per colore dominante. Usa "Ripristina ordine" per annullare.', 'ok');
        }
      }

      const nextSorted = sortSlots(workingItems, nextKey, nextDir, colorScores);
      dispatch({
        type: 'SET_ITEMS_ORDER',
        orderedIds: nextSorted.map((s) => s.slotId),
      });
      if (nextKey !== 'dominant-color') {
        notify('Lista slot ordinata. Usa "Ripristina ordine" per annullare.', 'ok');
      }
    } finally {
      setSortingBusy(false);
    }
  };

  return (
    <aside className="sidebar" aria-label="Pannello film e coda">
      <div className="panel-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'search'}
          className={`panel-tab ${tab === 'search' ? 'active' : ''}`}
          onClick={() => onTabChange('search')}
        >
          <Search size={13} />
          <span>Cerca</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'batch'}
          className={`panel-tab ${tab === 'batch' ? 'active' : ''}`}
          onClick={() => onTabChange('batch')}
        >
          <ListChecks size={13} />
          <span>Importa elenco</span>
          {pendingOrSkipped > 0 && (
            <span className={`tab-badge ${batchCounts.skipped > 0 ? 'warn' : ''}`}>
              {pendingOrSkipped}
            </span>
          )}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'list'}
          className={`panel-tab ${tab === 'list' ? 'active' : ''}`}
          onClick={() => onTabChange('list')}
        >
          <Layers size={13} />
          <span>Locandine</span>
        </button>
      </div>

      <div ref={panelBodyRef} className="panel-body scroller">
        {tab === 'search' && (
          <>
            {!hasApiKey && (
              <div className="notice warn">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  Nessuna chiave TMDB configurata. Inserisci la tua chiave BYOK per cercare film e
                  locandine, oppure usa i pulsanti manuali qui sotto.
                  <div className="inline-row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                    <button className="btn btn-sm" onClick={onOpenSettings}>
                      Configura TMDB
                    </button>
                    <a
                      href={TMDB_API_SETTINGS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-ghost btn-sm"
                    >
                      <ExternalLink size={12} />
                      <span>Richiedi chiave TMDB</span>
                    </a>
                  </div>
                </div>
              </div>
            )}

            <form className="search-bar" onSubmit={(e) => void handleSearch(e)}>
              <input
                className="input"
                type="search"
                aria-label="Cerca film per titolo e anno"
                placeholder="Es. Resurrection, Oldboy, Pompo, la cinefila…"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  if (!next.trim()) {
                    setResults([]);
                    setSearchError(null);
                  }
                }}
              />
              <button className="btn btn-primary" type="submit" disabled={searching || !query.trim()}>
                <Search size={14} />
              </button>
            </form>

            <div className="row-2">
              <button
                className="btn btn-sm"
                onClick={() => {
                  const slot = addPlaceholderSlot(query.trim() || 'File locale', 'manual');
                  openImagePickerForSlot(slot.slotId, 'local');
                }}
              >
                <Upload size={13} />
                <span>Dal dispositivo</span>
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const slot = addPlaceholderSlot(query.trim() || 'URL remoto', 'manual');
                  openImagePickerForSlot(slot.slotId, 'remote');
                }}
              >
                <Link2 size={13} />
                <span>Da link</span>
              </button>
            </div>

            {searchError && <div className="notice danger">{searchError}</div>}
            {searching && <div className="stat-sub">Ricerca multilingua e deduplicazione…</div>}

            <div className="result-list">
              {results.map((cand) => {
                const isDup = existingTmdbIds.has(cand.id);
                return (
                  <div key={cand.id} className="result-card">
                    <div className="result-thumb">
                      {cand.posterPath ? (
                        <SafeThumbImage
                          src={buildTmdbImageUrl(cand.posterPath, 'w185')}
                          fallbackSrc={buildTmdbImageUrl(cand.posterPath, 'w342')}
                          alt={cand.title}
                          iconSize={20}
                        />
                      ) : (
                        <ImageIcon size={20} />
                      )}
                    </div>
                    <div className="result-meta">
                      <div className="result-title" title={cand.title}>
                        {cand.title} {cand.releaseYear ? `(${cand.releaseYear})` : ''}
                      </div>
                      <div className="result-subtitle" title={cand.originalTitle}>
                        {cand.originalTitle !== cand.title ? `${cand.originalTitle} · ` : ''}
                        {cand.originalLanguage.toUpperCase()} · ID {cand.id}
                      </div>
                      <div className="result-actions">
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleAddMovie(cand, false)}
                        >
                          <Plus size={12} />
                          <span>Aggiungi</span>
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => handleAddMovie(cand, true)}
                          title="Aggiungi e scegli subito la locandina"
                        >
                          <ImageIcon size={12} />
                          <span>Locandina</span>
                        </button>
                        {isDup && <span className="pill warn">Aggiunto</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'batch' && <BatchPanel onOpenSettings={onOpenSettings} />}

        {tab === 'list' && (
          <>
            <div className="inline-row" style={{ justifyContent: 'space-between', gap: 8 }}>
              {state.project.items.length > 0 ? (
                <button
                  type="button"
                  className={`btn btn-sm ${filterActive ? 'btn-active' : ''}`}
                  aria-haspopup="dialog"
                  aria-expanded={filterModalOpen}
                  onClick={() => setFilterModalOpen(true)}
                >
                  <SlidersHorizontal size={13} />
                  <span>Filtri</span>
                  {activeFilterCount > 0 && (
                    <span className="tab-badge warn">{activeFilterCount}</span>
                  )}
                </button>
              ) : (
                <span />
              )}
              <button
                className="btn btn-sm"
                onClick={() => addPlaceholderSlot('Vuota', 'placeholder')}
              >
                <Plus size={13} />
                <span>Aggiungi vuota</span>
              </button>
            </div>

            {state.project.items.length > 1 && (
              <div className="slot-order-bar" aria-label="Ordinamento e mescolamento slot">
                <span className="field-label">Ordine lista</span>
                <div className="slot-order-row">
                  <select
                    className="select"
                    aria-label="Criterio ordinamento slot"
                    value={sortKey}
                    disabled={sortingBusy}
                    onChange={(e) => {
                      const nextKey = e.target.value as SlotSortKey;
                      setSortKey(nextKey);
                      void handleSortSlots(nextKey, sortDir, sortColorAlgorithm);
                    }}
                  >
                    <option value="release-year">Data di uscita</option>
                    <option value="title">Alfabetico (titolo)</option>
                    <option value="original-title">Titolo originale</option>
                    <option value="runtime">Durata (min)</option>
                    <option value="dominant-color">Colore dominante</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn bordered"
                    title={sortDir === 'asc' ? 'Ordine crescente' : 'Ordine decrescente'}
                    aria-label={sortDir === 'asc' ? 'Inverti in decrescente' : 'Inverti in crescente'}
                    disabled={sortingBusy}
                    onClick={() => {
                      const nextDir = sortDir === 'asc' ? 'desc' : 'asc';
                      setSortDir(nextDir);
                      void handleSortSlots(sortKey, nextDir, sortColorAlgorithm);
                    }}
                  >
                    {sortDir === 'asc' ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
                  </button>
                  <span className="slot-order-sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="icon-btn bordered"
                    title="Mescola l'ordine in modo casuale"
                    aria-label="Mescola l'ordine in modo casuale"
                    disabled={sortingBusy}
                    onClick={handleShuffleSlots}
                  >
                    <Shuffle size={15} />
                  </button>
                </div>
                {sortKey === 'dominant-color' && (
                  <select
                    className="select"
                    aria-label="Algoritmo colore dominante ordinamento"
                    value={sortColorAlgorithm}
                    disabled={sortingBusy}
                    onChange={(e) => {
                      const nextAlgo = e.target.value as DominantColorAlgorithm;
                      setSortColorAlgorithm(nextAlgo);
                      void handleSortSlots(sortKey, sortDir, nextAlgo);
                    }}
                  >
                    {DOMINANT_COLOR_ALGORITHMS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        Algoritmo: {opt.label}
                      </option>
                    ))}
                  </select>
                )}
                {state.previousItemsOrder && (
                  <div className="inline-row" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        dispatch({ type: 'UNDO_ITEMS_ORDER' });
                        notify('Ordine precedente ripristinato.', 'info');
                      }}
                    >
                      <Undo2 size={13} />
                      <span>Ripristina ordine</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {filterActive && state.project.items.length > 0 && (
              <div className="inline-row slot-filter-summary" role="status">
                <span className="stat-sub">
                  {filteredSlots.length} di {state.project.items.length} locandine · riordino disattivato
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setListFilter(createDefaultSlotFilter())}
                >
                  <RotateCcw size={12} />
                  <span>Reset filtri</span>
                </button>
              </div>
            )}

            {state.project.items.length === 0 ? (
              <div className="stat-sub">Nessuno slot presente nel progetto.</div>
            ) : filteredSlots.length === 0 ? (
              <div className="stat-sub" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span>Nessuno slot corrisponde ai filtri attuali.</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => setListFilter(createDefaultSlotFilter())}
                >
                  Azzera filtri
                </button>
              </div>
            ) : (
              <div ref={listRef} className="slot-list">
                {filteredSlots.map(({ slot, originalIndex: index }) => {
                  const thumb = getMiniThumb(slot);
                  const title =
                    slot.tmdb?.title ||
                    slot.rawQuery ||
                    slot.image?.localFileName ||
                    `Slot #${index + 1}`;
                  const hasOverride = slotHasAnyOverride(slot);
                  const isDragging = !filterActive && dragState?.slotId === slot.slotId;
                  const showDropBefore =
                    !filterActive &&
                    dragState !== null &&
                    dragState.fromIndex !== dragState.dropIndex &&
                    dragState.dropIndex === index &&
                    dragState.fromIndex > index;
                  const showDropAfter =
                    !filterActive &&
                    dragState !== null &&
                    dragState.fromIndex !== dragState.dropIndex &&
                    dragState.dropIndex === index &&
                    dragState.fromIndex < index;

                  const preferredPickerTab =
                    slot.status === 'placeholder' && !slot.tmdb
                      ? 'placeholder'
                      : slot.tmdb
                        ? 'tmdb'
                        : slot.image?.kind === 'remote'
                          ? 'remote'
                          : 'local';

                  return (
                    <div
                      key={slot.slotId}
                      data-slot-row-id={slot.slotId}
                      data-reorder-item={filterActive ? undefined : 'true'}
                      className={[
                        'slot-item-row',
                        'slot-card-35mm',
                        state.selectedSlotId === slot.slotId ? 'selected' : '',
                        isDragging ? 'is-dragging' : '',
                        showDropBefore ? 'drop-before' : '',
                        showDropAfter ? 'drop-after' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={
                        isDragging && dragState
                          ? { transform: `translateY(${dragState.offsetY}px)` }
                          : undefined
                      }
                      onClick={() => dispatch({ type: 'SELECT_SLOT', slotId: slot.slotId })}
                    >
                      <div className="slot-sprockets" aria-hidden="true">
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                      </div>

                      <div className="slot-card-body">
                        <div className="slot-grip-col">
                          <button
                            type="button"
                            className="slot-drag-handle"
                            aria-label={`Trascina per riordinare ${title}`}
                            title={
                              filterActive
                                ? 'Disattiva i filtri per riordinare'
                                : 'Trascina per riordinare'
                            }
                            disabled={filterActive}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => {
                              if (filterActive) return;
                              handleHandlePointerDown(e, slot.slotId, index);
                            }}
                            onPointerMove={handleHandlePointerMove}
                            onPointerUp={(e) => finishPointerDrag(e, false)}
                            onPointerCancel={(e) => finishPointerDrag(e, true)}
                            onLostPointerCapture={() => {
                              if (activeDragRef.current?.slotId === slot.slotId) {
                                cancelPointerDrag();
                              }
                            }}
                          >
                            <GripVertical size={18} />
                          </button>
                          <SlotPositionInput
                            index={index}
                            total={state.project.items.length}
                            title={title}
                            disabled={filterActive}
                            onCommit={(toIndex) =>
                              dispatch({
                                type: 'MOVE_SLOT_TO_INDEX',
                                fromIndex: index,
                                toIndex,
                              })
                            }
                          />
                        </div>

                        <button
                          type="button"
                          className="slot-mini-thumb"
                          title={`Cambia locandina di ${title}`}
                          aria-label={`Cambia locandina di ${title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openImagePickerForSlot(slot.slotId, preferredPickerTab);
                          }}
                        >
                          {thumb ? (
                            <SafeThumbImage
                              src={thumb}
                              fallbackSrc={
                                slot.image?.kind === 'tmdb' && slot.image.filePath
                                  ? buildTmdbImageUrl(slot.image.filePath, 'w342')
                                  : slot.image?.previewUrl || null
                              }
                              alt={title}
                              isLocal={slot.image?.kind === 'local'}
                              loading="lazy"
                              iconSize={20}
                            />
                          ) : (
                            <EmptyPosterIcon
                              variant={getEmptyPosterVariant(slot.slotId)}
                              size={22}
                            />
                          )}
                        </button>

                        <div className="slot-item-main">
                          <div className="slot-item-info">
                            <div className="slot-item-title" title={title}>{title}</div>
                            <div className="inline-row" style={{ gap: 5, marginTop: 3, flexWrap: 'wrap' }}>
                              {slot.tmdb?.releaseYear && (
                                <span className="stat-sub">{slot.tmdb.releaseYear}</span>
                              )}
                              {slot.status === 'skipped' && <span className="pill warn">Saltato</span>}
                              {slot.status === 'placeholder' && (
                                <span className="pill neutral">Vuota</span>
                              )}
                              {slot.image?.kind === 'local' && <span className="pill info">Locale</span>}
                              {slot.image?.kind === 'remote' && <span className="pill info">Link</span>}
                              {slot.image?.corsStatus === 'blocked' && (
                                <span
                                  className="pill danger"
                                  title="Immagine esterna bloccata dal server di origine"
                                >
                                  Bloccata
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="slot-actions-row">
                            {hasOverride && <span className="pill ok slot-override-pill">Ritoccata</span>}
                            <button
                              type="button"
                              className="slot-action-btn"
                              title={filterActive ? 'Disattiva i filtri per riordinare' : 'Sposta su'}
                              aria-label={`Sposta su ${title}`}
                              disabled={filterActive || index === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                dispatch({ type: 'MOVE_SLOT_BY', slotId: slot.slotId, delta: -1 });
                              }}
                            >
                              <ArrowUp size={15} />
                            </button>
                            <button
                              type="button"
                              className="slot-action-btn"
                              title={filterActive ? 'Disattiva i filtri per riordinare' : 'Sposta giù'}
                              aria-label={`Sposta giù ${title}`}
                              disabled={filterActive || index === state.project.items.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                dispatch({ type: 'MOVE_SLOT_BY', slotId: slot.slotId, delta: 1 });
                              }}
                            >
                              <ArrowDown size={15} />
                            </button>
                            <button
                              type="button"
                              className="slot-action-btn"
                              title="Cambia locandina"
                              aria-label={`Cambia locandina ${title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openImagePickerForSlot(slot.slotId, preferredPickerTab);
                              }}
                            >
                              <ImageIcon size={15} />
                            </button>
                            <button
                              type="button"
                              className="slot-action-btn"
                              title="Duplica locandina"
                              aria-label={`Duplica ${title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                dispatch({ type: 'DUPLICATE_SLOT', slotId: slot.slotId });
                              }}
                            >
                              <CopyPlus size={15} />
                            </button>
                            <button
                              type="button"
                              className="slot-action-btn danger"
                              title="Rimuovi locandina"
                              aria-label={`Rimuovi ${title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                dispatch({ type: 'REMOVE_SLOT', slotId: slot.slotId });
                              }}
                            >
                              <Scissors size={15} />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="slot-optical-track" aria-hidden="true" />
                      <div className="slot-sprockets" aria-hidden="true">
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                        <span className="slot-sprocket-hole" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TMDB Attribution moved inside Film sidebar to maximize collage height */}
        <div className="sidebar-attribution">
          <TmdbAttribution />
        </div>
      </div>

      <dialog
        ref={filterDialogRef}
        className="modal-dialog compact"
        aria-label="Filtri lista slot"
        onClose={() => setFilterModalOpen(false)}
      >
        <div className="modal-inner">
          <div className="modal-header">
            <h2>Filtri locandine</h2>
            <button
              type="button"
              className="icon-btn bordered"
              aria-label="Chiudi"
              title="Chiudi"
              onClick={() => setFilterModalOpen(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="modal-body scroller">
            <label className="field">
              <span className="field-label">Ricerca testuale</span>
              <input
                className="input"
                type="search"
                aria-label="Filtra slot per titolo"
                placeholder="Titolo, titolo originale, anno o #indice…"
                value={listFilter.query}
                onChange={(e) =>
                  setListFilter((prev) => ({ ...prev, query: e.target.value }))
                }
              />
            </label>

            <label className="field">
              <span className="field-label">Stato</span>
              <select
                className="select"
                aria-label="Filtra per stato slot"
                value={listFilter.status}
                onChange={(e) =>
                  setListFilter((prev) => ({
                    ...prev,
                    status: e.target.value as SlotStatusFilter,
                  }))
                }
              >
                <option value="all">Tutti gli stati</option>
                <option value="confirmed">Confermate</option>
                <option value="placeholder">Vuote</option>
                <option value="manual">Manuali</option>
                <option value="skipped">Saltate</option>
                <option value="not_found">Non trovate</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">Ritocco</span>
              <select
                className="select"
                aria-label="Filtra per override stile"
                value={listFilter.override}
                onChange={(e) =>
                  setListFilter((prev) => ({
                    ...prev,
                    override: e.target.value as SlotOverrideFilter,
                  }))
                }
              >
                <option value="all">Tutte le locandine</option>
                <option value="with_override">Ritoccate</option>
                <option value="without_override">Stile comune</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">Provenienza</span>
              <select
                className="select"
                aria-label="Filtra per fonte immagine"
                value={listFilter.imageKind}
                onChange={(e) =>
                  setListFilter((prev) => ({
                    ...prev,
                    imageKind: e.target.value as SlotImageFilter,
                  }))
                }
              >
                <option value="all">Tutte le fonti</option>
                <option value="tmdb">TMDB</option>
                <option value="local">Dal dispositivo</option>
                <option value="remote">Da link</option>
                <option value="missing">Senza immagine</option>
              </select>
            </label>

            <div className="notice info" style={{ fontSize: 12 }}>
              <span>
                Mostrate <strong>{filteredSlots.length}</strong> di{' '}
                <strong>{state.project.items.length}</strong> locandine.
                {filterActive ? ' Il riordino è disattivato mentre un filtro è attivo.' : ''}
              </span>
            </div>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!filterActive}
              onClick={() => setListFilter(createDefaultSlotFilter())}
            >
              <RotateCcw size={13} />
              <span>Azzera filtri</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setFilterModalOpen(false)}
            >
              Applica
            </button>
          </div>
        </div>
      </dialog>
    </aside>
  );
}
