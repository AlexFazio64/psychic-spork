import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Image as ImageIcon,
  ListPlus,
  Pencil,
  Search,
  SkipForward,
  Upload,
} from 'lucide-react';
import { TMDB_API_SETTINGS_URL, buildTmdbImageUrl, searchMovies } from '../api/tmdb.ts';
import {
  getBatchCounts,
  getNextRowIdByStatus,
  parseBatchInput,
  transitionBatchRow,
} from '../domain/batch.ts';
import { createEmptySlot, type BatchRowStatus, type TmdbSearchCandidate } from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';
import { SafeThumbImage } from './SafeThumbImage.tsx';

type FilterMode = 'all' | BatchRowStatus;

interface BatchPanelProps {
  onOpenSettings: () => void;
}

export function BatchPanel({ onOpenSettings }: BatchPanelProps) {
  const { state, dispatch, notify, openImagePickerForSlot } = useStudio();
  const [pasteText, setPasteText] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<TmdbSearchCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createSkippedPlaceholder, setCreateSkippedPlaceholder] = useState(false);

  const hasApiKey = state.settings.apiKey.trim().length > 0;
  const rows = state.project.batchQueue;
  const counts = useMemo(() => getBatchCounts(rows), [rows]);

  const existingTmdbIds = useMemo(() => {
    const set = new Set<number>();
    for (const item of state.project.items) {
      if (item.tmdb?.id) set.add(item.tmdb.id);
    }
    return set;
  }, [state.project.items]);

  const filteredRows = useMemo(
    () => (filter === 'all' ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  const activeRow = useMemo(
    () => rows.find((r) => r.id === activeRowId) ?? null,
    [rows, activeRowId],
  );

  // Carica i candidati quando si seleziona una riga attiva
  useEffect(() => {
    if (!activeRow || !hasApiKey) {
      setCandidates([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void searchMovies(activeRow.rawQuery, state.settings)
      .then((results) => {
        if (cancelled) return;
        setCandidates(results.slice(0, 10));
        if (results.length === 0 && activeRow.status === 'pending') {
          dispatch({
            type: 'UPDATE_BATCH_ROW',
            rowId: activeRow.id,
            patch: { status: 'not_found' },
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Errore ricerca batch.';
        setError(msg);
        dispatch({
          type: 'UPDATE_BATCH_ROW',
          rowId: activeRow.id,
          patch: { lastError: msg },
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRow?.id, activeRow?.rawQuery, hasApiKey, state.settings, dispatch]);

  const handleEnqueue = () => {
    const parsed = parseBatchInput(pasteText);
    if (parsed.length === 0) return;
    dispatch({ type: 'ADD_BATCH_ROWS', rows: parsed });
    setPasteText('');
    if (!activeRowId && parsed[0]) {
      setActiveRowId(parsed[0].id);
    }
    notify(`Aggiunte ${parsed.length} righe alla coda di ricerca.`, 'ok');
  };

  const advanceAfterAction = (rowId: string, nextStatus: BatchRowStatus) => {
    const updatedRows = transitionBatchRow(rows, rowId, { status: nextStatus });
    const nextPending = getNextRowIdByStatus(updatedRows, rowId, ['pending']);
    const nextSkipped = getNextRowIdByStatus(updatedRows, rowId, ['skipped']);
    setActiveRowId(nextPending ?? nextSkipped ?? null);
  };

  const handleConfirmCandidate = (candidate: TmdbSearchCandidate) => {
    if (!activeRow) return;
    const existingSlot = activeRow.linkedSlotId
      ? state.project.items.find((i) => i.slotId === activeRow.linkedSlotId)
      : null;

    const posterUrl = candidate.posterPath
      ? buildTmdbImageUrl(candidate.posterPath, 'original')
      : null;

    const movieRef = {
      id: candidate.id,
      title: candidate.title,
      originalTitle: candidate.originalTitle,
      releaseYear: candidate.releaseYear,
      originalLanguage: candidate.originalLanguage,
      posterPath: candidate.posterPath,
      backdropPath: candidate.backdropPath,
    };

    const defaultImage =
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
        : null;

    if (existingSlot) {
      dispatch({
        type: 'UPDATE_SLOT',
        slotId: existingSlot.slotId,
        patch: {
          status: 'confirmed',
          rawQuery: activeRow.rawQuery,
          tmdb: movieRef,
          image: defaultImage,
        },
      });
      dispatch({
        type: 'UPDATE_BATCH_ROW',
        rowId: activeRow.id,
        patch: { status: 'confirmed', linkedSlotId: existingSlot.slotId, lastError: null },
      });
    } else {
      const slot = {
        ...createEmptySlot(activeRow.rawQuery, 'confirmed'),
        tmdb: movieRef,
        image: defaultImage,
      };
      dispatch({ type: 'ADD_SLOT', slot, select: true });
      dispatch({
        type: 'UPDATE_BATCH_ROW',
        rowId: activeRow.id,
        patch: { status: 'confirmed', linkedSlotId: slot.slotId, lastError: null },
      });
    }

    advanceAfterAction(activeRow.id, 'confirmed');
  };

  const handleSkipRow = () => {
    if (!activeRow) return;
    let linkedSlotId = activeRow.linkedSlotId ?? null;
    if (createSkippedPlaceholder && !linkedSlotId) {
      const placeholder = createEmptySlot(activeRow.rawQuery, 'skipped');
      dispatch({ type: 'ADD_SLOT', slot: placeholder, select: false });
      linkedSlotId = placeholder.slotId;
    }
    dispatch({
      type: 'UPDATE_BATCH_ROW',
      rowId: activeRow.id,
      patch: { status: 'skipped', linkedSlotId },
    });
    advanceAfterAction(activeRow.id, 'skipped');
  };

  const handleManualResolve = (tab: 'local' | 'remote') => {
    if (!activeRow) return;
    const existingSlot = activeRow.linkedSlotId
      ? state.project.items.find((i) => i.slotId === activeRow.linkedSlotId)
      : null;

    let slotId = existingSlot?.slotId;
    if (!slotId) {
      const slot = createEmptySlot(activeRow.rawQuery, 'manual');
      dispatch({ type: 'ADD_SLOT', slot, select: true });
      slotId = slot.slotId;
    }
    dispatch({
      type: 'UPDATE_BATCH_ROW',
      rowId: activeRow.id,
      patch: { status: 'manual', linkedSlotId: slotId },
    });
    openImagePickerForSlot(slotId, tab);
    advanceAfterAction(activeRow.id, 'manual');
  };

  const statusPill = (status: BatchRowStatus) => {
    if (status === 'confirmed') return <span className="pill ok">Aggiunto</span>;
    if (status === 'skipped') return <span className="pill warn">Saltato</span>;
    if (status === 'not_found') return <span className="pill danger">Errore</span>;
    if (status === 'manual') return <span className="pill info">Manuale</span>;
    return <span className="pill neutral">In coda</span>;
  };

  return (
    <>
      <section className="section">
        <div className="field">
          <label className="field-label" htmlFor="batch-textarea">
            <span>Incolla un film per riga (anno opzionale)</span>
          </label>
          <textarea
            id="batch-textarea"
            className="textarea"
            rows={5}
            style={{ minHeight: 112 }}
            placeholder={'Pulp Fiction\nTre Manifesti a Ebbing Missouri\nHellboy (2004)\nParasite'}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
        </div>
        <div className="inline-row" style={{ justifyContent: 'space-between', gap: 6 }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleEnqueue}
            disabled={!pasteText.trim()}
          >
            <ListPlus size={13} />
            <span>Aggiungi alla coda di ricerca</span>
          </button>
          {rows.length > 0 && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                dispatch({ type: 'CLEAR_BATCH_QUEUE' });
                setActiveRowId(null);
                setCandidates([]);
              }}
            >
              Pulisci coda
            </button>
          )}
        </div>
      </section>

      {!hasApiKey && (
        <div className="notice warn">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            Per la ricerca automatica su TMDB configura la tua chiave API. Puoi comunque risolvere
            ogni riga manualmente dal dispositivo o da link.
            <div className="inline-row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              <button className="btn btn-sm" onClick={onOpenSettings}>
                Apri Impostazioni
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

      {rows.length > 0 && (
        <section className="section">
          <div className="batch-filter-chips" role="group" aria-label="Filtra coda di ricerca">
            <button
              className={`chip-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Tutti ({counts.total})
            </button>
            <button
              className={`chip-btn ${filter === 'pending' ? 'active' : ''}`}
              onClick={() => setFilter('pending')}
            >
              In coda ({counts.pending})
            </button>
            <button
              className={`chip-btn ${filter === 'skipped' ? 'active' : ''}`}
              onClick={() => setFilter('skipped')}
            >
              Saltati ({counts.skipped})
            </button>
            <button
              className={`chip-btn ${filter === 'not_found' ? 'active' : ''}`}
              onClick={() => setFilter('not_found')}
            >
              Errori ({counts.notFound})
            </button>
          </div>

          <div className="batch-row-list scroller">
            {filteredRows.map((row) => (
              <button
                key={row.id}
                className={`batch-row ${activeRowId === row.id ? 'active' : ''}`}
                onClick={() => setActiveRowId(row.id)}
              >
                <span className="batch-row-title">{row.rawQuery}</span>
                {statusPill(row.status)}
              </button>
            ))}
          </div>

          <label className="check-row" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={createSkippedPlaceholder}
              onChange={(e) => setCreateSkippedPlaceholder(e.target.checked)}
            />
            <span>Crea una locandina vuota quando salti</span>
          </label>
        </section>
      )}

      {rows.length > 0 && !activeRow && counts.pending === 0 && counts.skipped === 0 && (
        <div className="notice ok">
          <Check size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Coda completata: {counts.confirmed + counts.manual} su {counts.total} film aggiunti
            {counts.notFound > 0 ? ` (${counts.notFound} con errori da verificare)` : ''}.
          </span>
        </div>
      )}

      {activeRow && (
        <section className="section">
          <div className="section-title">
            <span>Titoli trovati</span>
            {statusPill(activeRow.status)}
          </div>

          <div className="batch-query-wrap">
            <input
              className="input batch-query-input"
              aria-label="Modifica query riga attiva"
              value={activeRow.rawQuery}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_BATCH_ROW',
                  rowId: activeRow.id,
                  patch: { rawQuery: e.target.value, status: 'pending' },
                })
              }
            />
            <Pencil size={13} className="batch-query-icon" aria-hidden="true" />
          </div>

          <div className="batch-actions-row">
            <button className="btn btn-sm" onClick={handleSkipRow}>
              <SkipForward size={13} />
              <span>Salta</span>
            </button>
            <button className="btn btn-sm" onClick={() => handleManualResolve('local')}>
              <Upload size={13} />
              <span>Carica</span>
            </button>
            <button className="btn btn-sm" onClick={() => handleManualResolve('remote')}>
              <ImageIcon size={13} />
              <span>Link</span>
            </button>
          </div>

          {error && <div className="notice danger">{error}</div>}
          {loading && <div className="stat-sub">Ricerca su TMDB in corso…</div>}

          {!loading && hasApiKey && candidates.length === 0 && !error && (
            <div className="notice warn">
              <Search size={14} style={{ flexShrink: 0 }} />
              <span>Nessun risultato trovato. Prova a modificare il titolo oppure risolvi manualmente.</span>
            </div>
          )}

          <div className="result-list">
            {candidates.map((cand) => {
              const isDup = existingTmdbIds.has(cand.id);
              const langAndOrig =
                cand.originalTitle && cand.originalTitle !== cand.title
                  ? `${cand.originalLanguage.toUpperCase()} / ${cand.originalTitle}`
                  : cand.originalLanguage.toUpperCase();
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
                  <div className="result-meta batch-result-meta">
                    <div className="result-title" title={cand.title}>
                      {cand.title}
                    </div>
                    {cand.releaseYear && (
                      <div className="result-subtitle">{cand.releaseYear}</div>
                    )}
                    <div className="result-subtitle" title={langAndOrig}>
                      {langAndOrig}
                    </div>
                    <div className="result-actions batch-result-actions">
                      {isDup && <span className="pill warn">Aggiunto</span>}
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ marginLeft: 'auto' }}
                        onClick={() => handleConfirmCandidate(cand)}
                      >
                        <Check size={12} />
                        <span>Conferma</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
