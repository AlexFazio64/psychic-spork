import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Focus,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Paintbrush,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudio } from '../state/studioContext.tsx';
import { CollageRenderer } from './CollageRenderer.tsx';

type CanvasFocusMode = 'off' | 'dim' | 'blur';

interface CollageViewportProps {
  onEffectiveScaleChange: (scale: number) => void;
  onJumpToSearch: () => void;
  onInspectSelectedSlot: () => void;
  onSelectSlotFromCanvas?: (slotId: string) => void;
  fullscreenRequestNonce?: number;
}

interface Point {
  x: number;
  y: number;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 3.0;
const TAP_SLOP_PX = 6;

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(value * 1000) / 1000));
}

export function CollageViewport({
  onEffectiveScaleChange,
  onJumpToSearch,
  onInspectSelectedSlot,
  onSelectSlotFromCanvas,
  fullscreenRequestNonce = 0,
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

  const containerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panLayerRef = useRef<HTMLDivElement>(null);
  const collageRootRef = useRef<HTMLDivElement>(null);
  const hudZoomLabelRef = useRef<HTMLSpanElement>(null);
  const stageRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(
    null,
  );

  const [fitScale, setFitScale] = useState(0.35);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusMode, setFocusMode] = useState<CanvasFocusMode>('off');

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const panStartRef = useRef<{
    pointerId: number;
    startClient: Point;
    startPan: Point;
    moved: boolean;
    targetSlotId: string | null;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midpoint: Point;
    startScale: number;
    startPan: Point;
  } | null>(null);

  const effectiveScale = state.zoom === 0 ? fitScale : state.zoom;
  const effectiveScaleRef = useRef(effectiveScale);
  const panRef = useRef(pan);
  const liveScaleRef = useRef(effectiveScale);
  const livePanRef = useRef<Point>(pan);
  const rafIdRef = useRef<number | null>(null);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const isInteractingRef = useRef(false);
  const dirtyCommitRef = useRef(false);
  effectiveScaleRef.current = effectiveScale;
  panRef.current = pan;

  const hasItems = state.project.items.length > 0;

  const setInteracting = useCallback((active: boolean) => {
    if (isInteractingRef.current === active) return;
    isInteractingRef.current = active;
    stageRef.current?.classList.toggle('is-interacting', active);
  }, []);

  const applyVisualTransform = useCallback(() => {
    rafIdRef.current = null;
    const p = livePanRef.current;
    const s = liveScaleRef.current;
    if (panLayerRef.current) {
      panLayerRef.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) scale(${s})`;
    }
    if (hudZoomLabelRef.current) {
      hudZoomLabelRef.current.textContent = `${Math.round(s * 100)}%`;
    }
  }, []);

  const scheduleVisualTransform = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(applyVisualTransform);
  }, [applyVisualTransform]);

  const refreshStageRect = useCallback(() => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cached = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    stageRectRef.current = cached;
    return cached;
  }, []);

  const commitGesture = useCallback(() => {
    if (wheelCommitTimerRef.current !== null) {
      window.clearTimeout(wheelCommitTimerRef.current);
      wheelCommitTimerRef.current = null;
    }
    setInteracting(false);
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
      applyVisualTransform();
    }
    const nextPan = livePanRef.current;
    const nextScale = liveScaleRef.current;
    if (collageRootRef.current) {
      const invScale =
        Number.isFinite(nextScale) && nextScale > 0
          ? Math.min(20, Math.max(0.35, Number((1 / nextScale).toFixed(3))))
          : 1;
      collageRootRef.current.style.setProperty('--inv-scale', String(invScale));
    }
    if (!dirtyCommitRef.current) return;
    dirtyCommitRef.current = false;
    setPan(nextPan);
    if (nextScale !== effectiveScaleRef.current) {
      dispatch({ type: 'SET_ZOOM', zoom: nextScale });
    }
  }, [applyVisualTransform, dispatch, setInteracting]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) window.cancelAnimationFrame(rafIdRef.current);
      if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
    };
  }, []);

  // Sync refs to committed React state when not actively interacting
  useEffect(() => {
    if (isInteractingRef.current) return;
    liveScaleRef.current = effectiveScale;
    livePanRef.current = pan;
    applyVisualTransform();
  }, [effectiveScale, pan, applyVisualTransform]);

  // Compute fit-to-stage scale and cache stage rect whenever canvas or stage size changes
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const computeFit = () => {
      const rect = el.getBoundingClientRect();
      stageRectRef.current = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
      const pad = isFullscreen ? 24 : rect.width < 520 ? 20 : 48;
      const availW = Math.max(100, rect.width - pad);
      const availH = Math.max(100, rect.height - pad);
      const next = Math.min(availW / metrics.canvasWidth, availH / metrics.canvasHeight, 1);
      setFitScale(Math.max(MIN_SCALE, Math.round(next * 1000) / 1000));
    };

    computeFit();
    const observer = new ResizeObserver(computeFit);
    observer.observe(el);
    window.addEventListener('resize', refreshStageRect, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', refreshStageRect);
    };
  }, [metrics.canvasWidth, metrics.canvasHeight, isFullscreen, refreshStageRect]);

  useEffect(() => {
    onEffectiveScaleChange(effectiveScale);
  }, [effectiveScale, onEffectiveScaleChange]);

  // Reset pan when returning to auto-fit mode
  useEffect(() => {
    if (state.zoom === 0) {
      livePanRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
    }
  }, [state.zoom]);

  const wasNativeFsRef = useRef(false);
  const nativeFsEnteredAtRef = useRef(0);

  const enterFullscreen = useCallback(() => {
    wasNativeFsRef.current = false;
    nativeFsEnteredAtRef.current = 0;
    setIsFullscreen(true);
    setPan({ x: 0, y: 0 });
    dispatch({ type: 'SET_ZOOM', zoom: 0 });
    const node = containerRef.current;
    if (
      node &&
      document.fullscreenEnabled &&
      typeof node.requestFullscreen === 'function' &&
      !document.fullscreenElement
    ) {
      Promise.resolve(node.requestFullscreen())
        .then(() => {
          if (document.fullscreenElement === node) {
            wasNativeFsRef.current = true;
            nativeFsEnteredAtRef.current = Date.now();
          }
        })
        .catch(() => {
          // Fallback CSS fixed fullscreen già attivo (es. iOS Safari o webview sandboxed)
          wasNativeFsRef.current = false;
        });
    }
  }, [dispatch]);

  const exitFullscreen = useCallback(() => {
    wasNativeFsRef.current = false;
    nativeFsEnteredAtRef.current = 0;
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
    setIsFullscreen(false);
    setPan({ x: 0, y: 0 });
    dispatch({ type: 'SET_ZOOM', zoom: 0 });
  }, [dispatch]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  // Allow TopBar desktop button to trigger fullscreen toggle
  const lastNonceRef = useRef(fullscreenRequestNonce);
  useEffect(() => {
    if (fullscreenRequestNonce !== lastNonceRef.current) {
      lastNonceRef.current = fullscreenRequestNonce;
      toggleFullscreen();
    }
  }, [fullscreenRequestNonce, toggleFullscreen]);

  // Keep state synced with native browser fullscreen changes & Escape key (iOS fallback)
  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement === containerRef.current) {
        wasNativeFsRef.current = true;
        nativeFsEnteredAtRef.current = Date.now();
        setIsFullscreen(true);
      } else if (!document.fullscreenElement && wasNativeFsRef.current) {
        const heldMs = Date.now() - nativeFsEnteredAtRef.current;
        wasNativeFsRef.current = false;
        nativeFsEnteredAtRef.current = 0;
        // Se il browser/webview forza l'uscita immediata, mantieni attivo il fullscreen CSS
        if (heldMs > 500) {
          setIsFullscreen(false);
          setPan({ x: 0, y: 0 });
          dispatch({ type: 'SET_ZOOM', zoom: 0 });
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        exitFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen, exitFullscreen, dispatch]);

  // Non-passive wheel handler to zoom ONLY the collage stage (blocks browser pinch-zoom)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !hasItems) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = stageRectRef.current ?? refreshStageRect();
      if (!rect) return;
      const pointerX = e.clientX - (rect.left + rect.width / 2);
      const pointerY = e.clientY - (rect.top + rect.height / 2);

      const oldScale = liveScaleRef.current;
      const oldPan = livePanRef.current;

      // Trackpad pinch sets ctrlKey; normal wheel also zooms smoothly
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      const newScale = clampScale(oldScale * factor);
      if (newScale === oldScale) return;

      const scaleRatio = newScale / oldScale;
      livePanRef.current = {
        x: pointerX - (pointerX - oldPan.x) * scaleRatio,
        y: pointerY - (pointerY - oldPan.y) * scaleRatio,
      };
      liveScaleRef.current = newScale;
      dirtyCommitRef.current = true;
      setInteracting(true);
      scheduleVisualTransform();

      if (wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
      }
      wheelCommitTimerRef.current = window.setTimeout(() => {
        commitGesture();
      }, 140);
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [hasItems, refreshStageRect, setInteracting, scheduleVisualTransform, commitGesture]);

  const beginPinch = () => {
    const stage = stageRef.current;
    const pts = Array.from(pointersRef.current.values());
    if (!stage || pts.length < 2 || !pts[0] || !pts[1]) return;

    const rect = stageRectRef.current ?? refreshStageRect();
    if (!rect) return;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const dist = Math.hypot(dx, dy);
    const midpoint = {
      x: (pts[0].x + pts[1].x) / 2 - (rect.left + rect.width / 2),
      y: (pts[0].y + pts[1].y) / 2 - (rect.top + rect.height / 2),
    };

    pinchStartRef.current = {
      dist: Math.max(1, dist),
      midpoint,
      startScale: liveScaleRef.current,
      startPan: livePanRef.current,
    };
    panStartRef.current = null;
    setInteracting(true);
    setIsPanning(true);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasItems) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('.stage-hud') || target?.closest('.empty-stage')) return;

    refreshStageRect();
    const stage = e.currentTarget;
    stage.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      beginPinch();
      return;
    }

    if (pointersRef.current.size === 1) {
      const slotEl = target?.closest('[data-slot-id], [data-slot-cell]') as HTMLElement | null;
      panStartRef.current = {
        pointerId: e.pointerId,
        startClient: { x: e.clientX, y: e.clientY },
        startPan: livePanRef.current,
        moved: false,
        targetSlotId:
          slotEl?.getAttribute('data-slot-id') ?? slotEl?.getAttribute('data-slot-cell') ?? null,
      };
      pinchStartRef.current = null;
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const stage = stageRef.current;
    if (!stage) return;

    if (pointersRef.current.size >= 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      if (!pts[0] || !pts[1]) return;
      const rect = stageRectRef.current ?? refreshStageRect();
      if (!rect) return;
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const midpoint = {
        x: (pts[0].x + pts[1].x) / 2 - (rect.left + rect.width / 2),
        y: (pts[0].y + pts[1].y) / 2 - (rect.top + rect.height / 2),
      };

      const { dist: startDist, midpoint: startMid, startScale, startPan } = pinchStartRef.current;
      const nextScale = clampScale(startScale * (dist / startDist));
      const ratio = nextScale / startScale;

      livePanRef.current = {
        x: midpoint.x - (startMid.x - startPan.x) * ratio,
        y: midpoint.y - (startMid.y - startPan.y) * ratio,
      };
      liveScaleRef.current = nextScale;
      dirtyCommitRef.current = true;
      scheduleVisualTransform();
      return;
    }

    const panStart = panStartRef.current;
    if (panStart && panStart.pointerId === e.pointerId) {
      const dx = e.clientX - panStart.startClient.x;
      const dy = e.clientY - panStart.startClient.y;
      if (!panStart.moved && Math.hypot(dx, dy) > TAP_SLOP_PX) {
        panStart.moved = true;
        setInteracting(true);
        setIsPanning(true);
      }
      if (panStart.moved) {
        livePanRef.current = {
          x: panStart.startPan.x + dx,
          y: panStart.startPan.y + dy,
        };
        dirtyCommitRef.current = true;
        scheduleVisualTransform();
      }
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const hadPointer = pointersRef.current.delete(e.pointerId);
    if (!hadPointer) return;

    const panStart = panStartRef.current;
    if (
      !cancelled &&
      pointersRef.current.size === 0 &&
      panStart &&
      panStart.pointerId === e.pointerId &&
      !panStart.moved
    ) {
      dispatch({ type: 'SELECT_SLOT', slotId: panStart.targetSlotId });
      if (panStart.targetSlotId) {
        onSelectSlotFromCanvas?.(panStart.targetSlotId);
      }
    }

    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.entries())[0];
      if (remaining) {
        const [remId, remPt] = remaining;
        panStartRef.current = {
          pointerId: remId,
          startClient: remPt,
          startPan: livePanRef.current,
          moved: true,
          targetSlotId: null,
        };
        pinchStartRef.current = null;
        return;
      }
    }

    if (pointersRef.current.size === 0) {
      panStartRef.current = null;
      pinchStartRef.current = null;
      setIsPanning(false);
      commitGesture();
    }
  };

  const stepZoom = (delta: number) => {
    const current = state.zoom === 0 ? effectiveScale : state.zoom;
    const next = clampScale(current + delta);
    dispatch({ type: 'SET_ZOOM', zoom: next });
  };

  const fitAndCenter = () => {
    setPan({ x: 0, y: 0 });
    dispatch({ type: 'SET_ZOOM', zoom: 0 });
  };

  const isTransparent = state.project.globalStyle.background.type === 'transparent';
  const selectedLabel = selectedSlot
    ? selectedSlot.tmdb?.title ||
      selectedSlot.rawQuery ||
      selectedSlot.image?.localFileName ||
      'Slot selezionato'
    : '';

  return (
    <main
      ref={containerRef}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      className={`viewport-column ${isFullscreen ? 'is-fullscreen' : ''}`}
    >
      <div
        ref={stageRef}
        className={`viewport-stage ${hasItems ? 'stage-interactive' : 'scroller'} ${isPanning ? 'is-panning' : ''}`}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={(e) => endPointer(e, false)}
        onPointerCancel={(e) => endPointer(e, true)}
      >
        {!hasItems ? (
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
          <>
            {/* Floating HUD overlay — zero fixed vertical bar wasted */}
            <div className="stage-hud" role="region" aria-label="Controlli vista collage">
              <span className="stage-hud-info">
                {metrics.canvasWidth}×{metrics.canvasHeight} · {metrics.cols}×{metrics.rows}
              </span>

              <div className="stage-hud-controls" role="group" aria-label="Zoom e schermo intero">
                <button
                  type="button"
                  className="hud-btn"
                  title="Riduci zoom"
                  aria-label="Riduci zoom"
                  onClick={() => stepZoom(-0.12)}
                >
                  <ZoomOut size={15} />
                </button>
                <span ref={hudZoomLabelRef} className="hud-zoom-label">
                  {Math.round(effectiveScale * 100)}%
                </span>
                <button
                  type="button"
                  className="hud-btn"
                  title="Aumenta zoom"
                  aria-label="Aumenta zoom"
                  onClick={() => stepZoom(0.12)}
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  type="button"
                  className="hud-btn"
                  title="Adatta e centra"
                  aria-label="Adatta allo schermo"
                  onClick={fitAndCenter}
                >
                  <RotateCcw size={14} />
                </button>
                {!isFullscreen && (
                  <button
                    type="button"
                    className={`hud-btn ${focusMode !== 'off' ? 'hud-btn-active' : ''}`}
                    aria-pressed={focusMode !== 'off'}
                    title={
                      focusMode === 'off'
                        ? 'Modalità focus: disattivata (clicca per attenuare gli altri slot)'
                        : focusMode === 'dim'
                          ? 'Modalità focus: scuro (clicca per aggiungere blur)'
                          : 'Modalità focus: scuro + blur (clicca per disattivare)'
                    }
                    aria-label={
                      focusMode === 'off'
                        ? 'Attiva modalità focus'
                        : focusMode === 'dim'
                          ? 'Modalità focus scuro, passa a blur'
                          : 'Disattiva modalità focus'
                    }
                    onClick={() =>
                      setFocusMode((prev) =>
                        prev === 'off' ? 'dim' : prev === 'dim' ? 'blur' : 'off',
                      )
                    }
                  >
                    <Focus size={14} />
                    {focusMode !== 'off' && (
                      <span>{focusMode === 'dim' ? 'Dim' : 'Blur'}</span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className={`hud-btn ${isFullscreen ? 'hud-btn-exit' : ''}`}
                  title={isFullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
                  aria-label={isFullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
                  onClick={toggleFullscreen}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 size={15} />
                      <span>Esci</span>
                    </>
                  ) : (
                    <Maximize2 size={15} />
                  )}
                </button>
              </div>
            </div>

            <div
              ref={panLayerRef}
              className="collage-pan-layer"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${effectiveScale})`,
              }}
            >
              <div
                className={['collage-frame', isTransparent ? 'checkerboard' : '']
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  width: `${metrics.canvasWidth}px`,
                  height: `${metrics.canvasHeight}px`,
                }}
              >
                <CollageRenderer
                  ref={collageRootRef}
                  project={state.project}
                  metrics={metrics}
                  settings={state.settings}
                  localAssetUrls={localAssetUrls}
                  scopeId={`preview-${state.project.id}`}
                  interactive
                  enableNativeDrag={false}
                  selectedSlotId={isFullscreen ? null : state.selectedSlotId}
                  focusMode={isFullscreen ? 'off' : focusMode}
                  selectionScale={effectiveScale}
                  onDoubleClickSlot={openImagePickerForSlot}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {selectedSlot && !isFullscreen && (
        <div className="mobile-slot-bar" aria-label="Azioni rapide slot selezionato">
          <span className="mobile-slot-title">{selectedLabel}</span>
          <div className="inline-row" style={{ gap: 6 }}>
            <button
              type="button"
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
              <ImageIcon size={14} />
              <span>Poster</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={onInspectSelectedSlot}>
              <Paintbrush size={14} />
              <span>Stile</span>
            </button>
            <button
              type="button"
              className="icon-btn bordered"
              title="Rimuovi slot"
              aria-label="Rimuovi slot selezionato"
              onClick={() => dispatch({ type: 'REMOVE_SLOT', slotId: selectedSlot.slotId })}
            >
              <Trash2 size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Deseleziona slot"
              aria-label="Deseleziona slot"
              onClick={() => dispatch({ type: 'SELECT_SLOT', slotId: null })}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
