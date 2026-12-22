import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { TMDB_API_SETTINGS_URL, buildTmdbImageUrl, searchMovies } from '../api/tmdb.ts';
import { getBatchCounts } from '../domain/batch.ts';
import { createEmptySlot, type TmdbSearchCandidate } from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';
import { BatchPanel } from './BatchPanel.tsx';

export type SidebarTab = 'search' | 'batch' | 'list';

interface LeftSidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onOpenSettings: () => void;
}

export function LeftSidebar({ tab, onTabChange, onOpenSettings }: LeftSidebarProps) {
  const {
    state,
    localAssetUrls,
    dispatch,
    openImagePickerForSlot,
    addPlaceholderSlot,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbSearchCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dragSlotId, setDragSlotId] = useState<string | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);

  const hasApiKey = state.settings.apiKey.trim().length > 0;
  const batchCounts = useMemo(() => getBatchCounts(state.project.batchQueue), [state.project.batchQueue]);
  const pendingOrSkipped = batchCounts.pending + batchCounts.skipped;

  const existingTmdbIds = useMemo(() => {
    const set = new Set<number>();
    for (const item of state.project.items) {
      if (item.tmdb?.id) set.add(item.tmdb.id);
    }
    return set;
  }, [state.project.items]);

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
    if (existingTmdbIds.has(candidate.id)) {
      const proceed = window.confirm(
        `"${candidate.title}" è già presente nel collage. Vuoi aggiungerlo comunque come duplicato?`,
      );
      if (!proceed) return;
    }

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
          <span>Batch</span>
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
          <span>Lista</span>
          <span className="tab-badge">{state.project.items.length}</span>
        </button>
      </div>

      <div className="panel-body scroller">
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
                placeholder="Es. Dune 2021, Oldboy, La Città Incantata…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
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
                <span>File locale</span>
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const slot = addPlaceholderSlot(query.trim() || 'URL remoto', 'manual');
                  openImagePickerForSlot(slot.slotId, 'remote');
                }}
              >
                <Link2 size={13} />
                <span>URL pubblico</span>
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
                        <img src={buildTmdbImageUrl(cand.posterPath, 'w185')} alt={cand.title} />
                      ) : (
                        <ImageIcon size={16} />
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
                          <span>Scegli poster</span>
                        </button>
                        {isDup && <span className="pill warn">Duplicato</span>}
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
            <div className="inline-row" style={{ justifyContent: 'space-between' }}>
              <span className="stat-sub">Trascina per riordinare gli slot</span>
              <button
                className="btn btn-sm"
                onClick={() => addPlaceholderSlot('Placeholder', 'placeholder')}
              >
                <Plus size={12} />
                <span>Slot vuoto</span>
              </button>
            </div>

            {state.project.items.length === 0 ? (
              <div className="stat-sub">Nessuno slot presente nel progetto.</div>
            ) : (
              <div className="slot-list">
                {state.project.items.map((slot, index) => {
                  const thumb = getMiniThumb(slot);
                  const title =
                    slot.tmdb?.title ||
                    slot.rawQuery ||
                    slot.image?.localFileName ||
                    `Slot #${index + 1}`;
                  return (
                    <div
                      key={slot.slotId}
                      draggable
                      className={[
                        'slot-item-row',
                        state.selectedSlotId === slot.slotId ? 'selected' : '',
                        dragOverSlotId === slot.slotId ? 'drag-over' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => dispatch({ type: 'SELECT_SLOT', slotId: slot.slotId })}
                      onDragStart={() => setDragSlotId(slot.slotId)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverSlotId(slot.slotId);
                      }}
                      onDragLeave={() => setDragOverSlotId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverSlotId(null);
                        if (dragSlotId && dragSlotId !== slot.slotId) {
                          dispatch({
                            type: 'REORDER_SLOTS',
                            fromSlotId: dragSlotId,
                            toSlotId: slot.slotId,
                          });
                        }
                        setDragSlotId(null);
                      }}
                    >
                      <GripVertical size={13} color="var(--text-muted)" />
                      <div className="slot-mini-thumb">
                        {thumb ? <img src={thumb} alt={title} /> : <ImageIcon size={13} />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="result-title" style={{ fontSize: 12 }}>
                          {title}
                        </div>
                        <div className="inline-row" style={{ gap: 4, marginTop: 2 }}>
                          <span className="stat-sub">#{index + 1}</span>
                          {slot.status === 'skipped' && <span className="pill warn">Saltato</span>}
                          {slot.image?.kind === 'local' && <span className="pill info">Locale</span>}
                          {slot.image?.kind === 'remote' && <span className="pill info">URL</span>}
                          {slot.image?.corsStatus === 'blocked' && (
                            <span className="pill danger">CORS</span>
                          )}
                        </div>
                      </div>
                      <div className="inline-row slot-row-actions" style={{ gap: 2 }}>
                        <button
                          className="icon-btn"
                          title="Sposta su"
                          aria-label={`Sposta su ${title}`}
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatch({ type: 'MOVE_SLOT_BY', slotId: slot.slotId, delta: -1 });
                          }}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Sposta giù"
                          aria-label={`Sposta giù ${title}`}
                          disabled={index === state.project.items.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatch({ type: 'MOVE_SLOT_BY', slotId: slot.slotId, delta: 1 });
                          }}
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Cambia locandina"
                          aria-label={`Cambia locandina ${title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openImagePickerForSlot(
                              slot.slotId,
                              slot.tmdb ? 'tmdb' : slot.image?.kind === 'remote' ? 'remote' : 'local',
                            );
                          }}
                        >
                          <ImageIcon size={13} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Duplica slot"
                          aria-label={`Duplica ${title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatch({ type: 'DUPLICATE_SLOT', slotId: slot.slotId });
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Rimuovi slot"
                          aria-label={`Rimuovi ${title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatch({ type: 'REMOVE_SLOT', slotId: slot.slotId });
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
