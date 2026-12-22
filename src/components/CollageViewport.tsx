import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, Plus, Upload } from 'lucide-react';
import { useStudio } from '../state/studioContext.tsx';
import { CollageRenderer } from './CollageRenderer.tsx';
import { TmdbAttribution } from './TmdbAttribution.tsx';

interface CollageViewportProps {
  onEffectiveScaleChange: (scale: number) => void;
  onJumpToSearch: () => void;
}

export function CollageViewport({
  onEffectiveScaleChange,
  onJumpToSearch,
}: CollageViewportProps) {
  const {
    state,
    metrics,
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
      const availW = Math.max(120, rect.width - 56);
      const availH = Math.max(120, rect.height - 56);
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

  return (
    <main className="viewport-column">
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

      <TmdbAttribution />
    </main>
  );
}
