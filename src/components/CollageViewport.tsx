import React, { useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Image as ImageIcon,
  Maximize2,
  Paintbrush,
  Plus,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudio } from '../state/studioContext.tsx';
import { CollageRenderer } from './CollageRenderer.tsx';
import { TmdbAttribution } from './TmdbAttribution.tsx';

interface CollageViewportProps {
  onEffectiveScaleChange: (scale: number) => void;
  onJumpToSearch: () => void;
  onInspectSelectedSlot: () => void;
}

export function CollageViewport({
  onEffectiveScaleChange,
  onJumpToSearch,
  onInspectSelectedSlot,
}: CollageViewportProps) {
  const {
    state,
    metrics,
    selectedSlot,
    localAssetUrls,
    dispatch,
    openImagePickerForSlot,
    addPlaceholderSlot,
  } = useStudio();
  const stageRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.35);
  const [draggedSlotId, setDraggedSlotId] = useState<string | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const computeFit = () => {
      const rect = el.getBoundingClientRect();
      const pad = rect.width < 520 ? 28 : 56;
      const availW = Math.max(120, rect.width - pad);
      const availH = Math.max(120, rect.height - pad);
      const next = Math.min(availW / metrics.canvasWidth, availH / metrics.canvasHeight, 1);
      setFitScale(Math.max(0.06, Math.round(next * 1000) / 1000));
    };

    computeFit();
    const observer = new ResizeObserver(computeFit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [metrics.canvasWidth, metrics.canvasHeight]);

  const effectiveScale = state.zoom === 0 ? fitScale : state.zoom;

  useEffect(() => {
    onEffectiveScaleChange(effectiveScale);
  }, [effectiveScale, onEffectiveScaleChange]);

  const stepZoom = (delta: number) => {
    const current = state.zoom === 0 ? effectiveScale : state.zoom;
    const next = Math.min(2, Math.max(0.08, Math.round((current + delta) * 100) / 100));
    dispatch({ type: 'SET_ZOOM', zoom: next });
  };

  const handleDragStart = (slotId: string, e: React.DragEvent) => {
    setDraggedSlotId(slotId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', slotId);
  };

  const handleDragOver = (slotId: string, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSlotId !== slotId) setDragOverSlotId(slotId);
  };

  const handleDrop = (targetSlotId: string, e: React.DragEvent) => {
    e.preventDefault();
    const sourceId = draggedSlotId || e.dataTransfer.getData('text/plain');
    setDragOverSlotId(null);
    setDraggedSlotId(null);
    if (sourceId && sourceId !== targetSlotId) {
      dispatch({ type: 'SWAP_SLOTS', slotAId: sourceId, slotBId: targetSlotId });
    }
  };

  const isTransparent = state.project.globalStyle.background.type === 'transparent';
  const selectedLabel = selectedSlot
    ? selectedSlot.tmdb?.title ||
      selectedSlot.rawQuery ||
      selectedSlot.image?.localFileName ||
      'Slot selezionato'
    : '';

  return (
    <main className="viewport-column">
      <div className="mobile-viewport-bar">
        <span className="resolution-chip">
          {metrics.canvasWidth}×{metrics.canvasHeight} · {metrics.cols}×{metrics.rows}
        </span>
        <div className="zoom-group" role="group" aria-label="Zoom anteprima mobile">
          <button
            className="icon-btn"
            title="Riduci zoom"
            aria-label="Riduci zoom"
            onClick={() => stepZoom(-0.1)}
          >
            <ZoomOut size={14} />
          </button>
          <span className="zoom-label">{Math.round(effectiveScale * 100)}%</span>
          <button
            className="icon-btn"
            title="Aumenta zoom"
            aria-label="Aumenta zoom"
            onClick={() => stepZoom(0.1)}
          >
            <ZoomIn size={14} />
          </button>
          <button
            className="icon-btn"
            title="Adatta allo schermo"
            aria-label="Adatta allo schermo"
            onClick={() => dispatch({ type: 'SET_ZOOM', zoom: 0 })}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      <div ref={stageRef} className="viewport-stage scroller">
        {state.project.items.length === 0 ? (
          <div className="empty-stage">
            <Clapperboard size={34} color="var(--accent)" />
            <h2>Componi il tuo collage di locandine</h2>
            <p>
              Cerca i film tramite TMDB (con chiave API BYOK), incolla una lista batch da confermare o
              skippare riga per riga, oppure carica direttamente immagini locali e URL pubblici.
            </p>
            <div className="inline-row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={onJumpToSearch}>
                <Plus size={14} />
                <span>Cerca o aggiungi film</span>
              </button>
              <button
                className="btn"
                onClick={() => {
                  const slot = addPlaceholderSlot('Locandina locale', 'manual');
                  openImagePickerForSlot(slot.slotId, 'local');
                }}
              >
                <Upload size={14} />
                <span>Carica immagine locale</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            className={['collage-frame', isTransparent ? 'checkerboard' : ''].filter(Boolean).join(' ')}
            style={{
              width: `${metrics.canvasWidth * effectiveScale}px`,
              height: `${metrics.canvasHeight * effectiveScale}px`,
            }}
          >
            <div
              style={{
                width: `${metrics.canvasWidth}px`,
                height: `${metrics.canvasHeight}px`,
                transform: `scale(${effectiveScale})`,
                transformOrigin: 'top left',
              }}
            >
              <CollageRenderer
                project={state.project}
                metrics={metrics}
                settings={state.settings}
                localAssetUrls={localAssetUrls}
                scopeId={`preview-${state.project.id}`}
                interactive
                selectedSlotId={state.selectedSlotId}
                dragOverSlotId={dragOverSlotId}
                onSelectSlot={(slotId) => dispatch({ type: 'SELECT_SLOT', slotId })}
                onDoubleClickSlot={(slotId) => openImagePickerForSlot(slotId)}
                onDragStartSlot={handleDragStart}
                onDragOverSlot={handleDragOver}
                onDropSlot={handleDrop}
                onDragLeaveSlot={() => setDragOverSlotId(null)}
              />
            </div>
          </div>
        )}
      </div>

      {selectedSlot && (
        <div className="mobile-slot-bar" aria-label="Azioni rapide slot selezionato">
          <span className="mobile-slot-title">{selectedLabel}</span>
          <div className="inline-row" style={{ gap: 6 }}>
            <button
              className="btn btn-sm"
              onClick={() =>
                openImagePickerForSlot(
                  selectedSlot.slotId,
                  selectedSlot.tmdb
                    ? 'tmdb'
                    : selectedSlot.image?.kind === 'remote'
                      ? 'remote'
                      : 'local',
                )
              }
            >
              <ImageIcon size={13} />
              <span>Poster</span>
            </button>
            <button className="btn btn-sm" onClick={onInspectSelectedSlot}>
              <Paintbrush size={13} />
              <span>Stile</span>
            </button>
            <button
              className="icon-btn bordered"
              title="Rimuovi slot"
              aria-label="Rimuovi slot selezionato"
              onClick={() => dispatch({ type: 'REMOVE_SLOT', slotId: selectedSlot.slotId })}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}

      <TmdbAttribution />
    </main>
  );
}
