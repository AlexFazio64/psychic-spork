import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, EyeOff, Upload } from 'lucide-react';
import { buildAmbientColorGrid } from '../domain/colorSort.ts';
import {
  downloadPngBlob,
  exportCollageAsPng,
  type ExportEngine,
} from '../export/exportPng.ts';
import {
  computeExportStageGeometry,
  hasPotentialOverflowTransform,
  type ExportStageGeometry,
  type RelativeBounds,
} from '../export/overscan.ts';
import {
  evaluateOutputSizeWarning,
  runExportPreflight,
  type PreflightResult,
} from '../export/preflight.ts';
import { useStudio } from '../state/studioContext.tsx';
import {
  extractDominantColorsBatch,
  renderAmbientBgDataUrl,
} from '../workers/imageWorkerClient.ts';
import { CollageRenderer } from './CollageRenderer.tsx';
import { NumericField } from './NumericField.tsx';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExportModal({ open, onClose }: ExportModalProps) {
  const { state, metrics, localAssetUrls, notify, openImagePickerForSlot } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const offscreenStageRef = useRef<HTMLDivElement>(null);
  const offscreenRef = useRef<HTMLDivElement>(null);

  const [scale, setScale] = useState(1);
  const [engine, setEngine] = useState<ExportEngine>('dom');
  const [bleedEnabled, setBleedEnabled] = useState(false);
  const [bleedPx, setBleedPx] = useState(120);
  const [autoFitBounds, setAutoFitBounds] = useState(true);
  const [measuredGeom, setMeasuredGeom] = useState<ExportStageGeometry | null>(null);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [ambientBgDataUrl, setAmbientBgDataUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasOverflowTransforms = useMemo(
    () => hasPotentialOverflowTransform(state.project.globalStyle.customCss, state.project.items),
    [state.project.globalStyle.customCss, state.project.items],
  );

  const stageGeom = useMemo(
    () =>
      measuredGeom && bleedEnabled && autoFitBounds
        ? measuredGeom
        : computeExportStageGeometry({
            canvasWidth: metrics.canvasWidth,
            canvasHeight: metrics.canvasHeight,
            enabled: bleedEnabled && engine === 'dom',
            bleedPx,
          }),
    [measuredGeom, bleedEnabled, autoFitBounds, engine, metrics.canvasWidth, metrics.canvasHeight, bleedPx],
  );

  const outW = Math.round(stageGeom.stageWidth * scale);
  const outH = Math.round(stageGeom.stageHeight * scale);
  const sizeWarning = evaluateOutputSizeWarning(outW, outH);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setPreflight(null);
      setAmbientBgDataUrl(null);
      setMeasuredGeom(null);
      setError(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    setMeasuredGeom(null);
  }, [bleedEnabled, bleedPx, autoFitBounds, metrics.canvasWidth, metrics.canvasHeight]);

  const handleRunPreflight = async (nextExcluded = excludedIds) => {
    setChecking(true);
    setError(null);
    try {
      const result = await runExportPreflight(
        state.project,
        state.settings,
        stageGeom.stageWidth,
        stageGeom.stageHeight,
        scale,
        nextExcluded,
      );
      setPreflight(result);

      const bg = state.project.globalStyle.background;
      if (bg.type === 'ambient-blur') {
        const visibleItems = state.project.items.slice(0, metrics.totalSlots);
        const entries = visibleItems
          .map((item) => {
            const src = result.hydratedUrls[item.slotId];
            return src ? { slotId: item.slotId, src, isLocal: true } : null;
          })
          .filter((e): e is { slotId: string; src: string; isLocal: boolean } => e !== null);
        const colorResults = await extractDominantColorsBatch(
          entries,
          4,
          bg.ambientAlgorithm ?? 'balanced',
        );
        const hexMap: Record<string, string | null> = {};
        for (const [slotId, info] of Object.entries(colorResults)) {
          hexMap[slotId] = info ? info.hex : null;
        }
        const rawGrid = buildAmbientColorGrid(
          visibleItems.map((i) => i.slotId),
          metrics.cols,
          metrics.rows,
          hexMap,
          bg.color || '#101012',
        );
        const dataUrl = await renderAmbientBgDataUrl({
          cols: metrics.cols,
          rows: metrics.rows,
          colors: rawGrid,
          fallbackHex: bg.color || '#101012',
          blurAmount: bg.ambientBlur ?? 65,
          saturationPct: bg.ambientSaturation ?? 120,
          brightnessPct: bg.ambientBrightness ?? 55,
          aspectRatio: metrics.canvasWidth / Math.max(1, metrics.canvasHeight),
        });
        setAmbientBgDataUrl(dataUrl);
      } else {
        setAmbientBgDataUrl(null);
      }

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore verifica immagini.';
      setError(msg);
      return null;
    } finally {
      setChecking(false);
    }
  };

  const measureTransformedBounds = (): RelativeBounds | null => {
    const rootEl = offscreenRef.current;
    const stageEl = offscreenStageRef.current;
    if (!rootEl || !stageEl) return null;

    const stageRect = stageEl.getBoundingClientRect();
    const originX = stageRect.left + stageGeom.offsetX;
    const originY = stageRect.top + stageGeom.offsetY;

    const rootRect = rootEl.getBoundingClientRect();
    let minX = rootRect.left - originX;
    let minY = rootRect.top - originY;
    let maxX = rootRect.right - originX;
    let maxY = rootRect.bottom - originY;

    const cells = rootEl.querySelectorAll<HTMLElement>('.collage-cell');
    for (const cell of cells) {
      const r = cell.getBoundingClientRect();
      minX = Math.min(minX, r.left - originX);
      minY = Math.min(minY, r.top - originY);
      maxX = Math.max(maxX, r.right - originX);
      maxY = Math.max(maxY, r.bottom - originY);
    }

    return { minX, minY, maxX, maxY };
  };

  const handleExport = async () => {
    if (state.project.items.length === 0) {
      notify('Aggiungi almeno un film prima di esportare.', 'warn');
      return;
    }

    setExporting(true);
    setError(null);
    try {
      const check = preflight ?? (await handleRunPreflight(excludedIds));
      if (!check) return;

      // Attende due frame così il nodo offscreen riceve i data URL hydrated
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      let activeGeom = computeExportStageGeometry({
        canvasWidth: metrics.canvasWidth,
        canvasHeight: metrics.canvasHeight,
        enabled: bleedEnabled && engine === 'dom',
        bleedPx,
      });

      if (bleedEnabled && engine === 'dom' && autoFitBounds) {
        const bounds = measureTransformedBounds();
        if (bounds) {
          activeGeom = computeExportStageGeometry({
            canvasWidth: metrics.canvasWidth,
            canvasHeight: metrics.canvasHeight,
            enabled: true,
            bleedPx,
            measuredBounds: bounds,
          });
          setMeasuredGeom(activeGeom);
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }
      }

      const captureNode =
        bleedEnabled && engine === 'dom' ? offscreenStageRef.current : offscreenRef.current;

      const { blob, engineUsed } = await exportCollageAsPng({
        engine,
        node: captureNode,
        project: state.project,
        metrics,
        hydratedUrls: check.hydratedUrls,
        scale,
        excludedSlotIds: excludedIds,
        stageWidth: activeGeom.stageWidth,
        stageHeight: activeGeom.stageHeight,
      });

      const finalW = Math.round(activeGeom.stageWidth * scale);
      const finalH = Math.round(activeGeom.stageHeight * scale);
      downloadPngBlob(blob, state.project.name, finalW, finalH);
      notify(
        `PNG lossless scaricato (${finalW}×${finalH} px · ${engineUsed}).`,
        'ok',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Esportazione PNG fallita.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <dialog
        ref={dialogRef}
        className="modal-dialog compact"
        aria-label="Esporta collage in PNG lossless"
        onClose={onClose}
      >
        {open && (
          <div className="modal-inner">
            <div className="modal-header">
              <h2>Esporta PNG lossless</h2>
              <button className="btn btn-ghost btn-sm" onClick={onClose}>
                Chiudi
              </button>
            </div>

            <div className="modal-body scroller">
              <div className="notice info">
                <span>
                  Formato di uscita: <strong>PNG lossless</strong> (nessuna compressione lossy,
                  supporto trasparenza alfa). Risoluzione effettiva:{' '}
                  <strong>{outW} × {outH} px</strong> ({((outW * outH) / 1_000_000).toFixed(1)} MP).
                </span>
              </div>

              <div className="row-2">
                <label className="field">
                  <span className="field-label">Fattore scala</span>
                  <select
                    className="select"
                    value={scale}
                    onChange={(e) => {
                      setScale(Number(e.target.value));
                      setPreflight(null);
                    }}
                  >
                    <option value={0.5}>0.5× (bozza rapida)</option>
                    <option value={1}>1× ({metrics.canvasWidth}×{metrics.canvasHeight})</option>
                    <option value={1.5}>1.5×</option>
                    <option value={2}>2× (alta risoluzione)</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">Motore rendering</span>
                  <select
                    className="select"
                    value={engine}
                    onChange={(e) => setEngine(e.target.value as ExportEngine)}
                  >
                    <option value="dom">DOM + CSS custom (fedele)</option>
                    <option value="canvas2d">Canvas 2D (veloce, fallback)</option>
                  </select>
                </label>
              </div>

              {engine === 'dom' && (
                <section className="section">
                  <h3 className="section-title">Overflow / trasformazioni 3D</h3>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={bleedEnabled}
                      onChange={(e) => {
                        setBleedEnabled(e.target.checked);
                        setPreflight(null);
                      }}
                    />
                    <span>Espandi area export (includi overflow 3D / bleed)</span>
                  </label>

                  {hasOverflowTransforms && !bleedEnabled && (
                    <div className="notice warn" style={{ fontSize: 11.5 }}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        Rilevate trasformazioni CSS o rotazioni slot: attiva questa opzione per
                        evitare tagli ai bordi del PNG.
                      </span>
                    </div>
                  )}

                  {bleedEnabled && (
                    <div className="row-2">
                      <NumericField
                        label="Bleed extra"
                        value={bleedPx}
                        min={0}
                        max={2000}
                        step={10}
                        unitSuffix="px"
                        ariaLabel="Bleed extra export"
                        onCommit={(val) => {
                          setBleedPx(val);
                          setPreflight(null);
                        }}
                      />
                      <label className="check-row" style={{ alignSelf: 'end', paddingBottom: 6 }}>
                        <input
                          type="checkbox"
                          checked={autoFitBounds}
                          onChange={(e) => setAutoFitBounds(e.target.checked)}
                        />
                        <span>Auto-fit bordi 3D</span>
                      </label>
                    </div>
                  )}
                </section>
              )}

              {sizeWarning && (
                <div className="notice warn">
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{sizeWarning}</span>
                </div>
              )}

              <div className="inline-row">
                <button
                  className="btn"
                  disabled={checking || exporting}
                  onClick={() => void handleRunPreflight()}
                >
                  {checking ? 'Verifica immagini…' : 'Verifica CORS e qualità'}
                </button>
              </div>

              {preflight && preflight.issues.length === 0 && (
                <div className="notice ok">
                  <span>Tutte le immagini sono pronte per l&apos;export PNG alla massima risoluzione.</span>
                </div>
              )}

              {preflight && preflight.issues.length > 0 && (
                <section className="section">
                  <h3 className="section-title">
                    Problemi rilevati ({preflight.issues.length})
                  </h3>
                  {preflight.issues.map((issue) => (
                    <div key={issue.slotId} className="notice warn" style={{ flexDirection: 'column', gap: 6 }}>
                      <div>
                        <strong>{issue.label}:</strong> {issue.message}
                      </div>
                      <div className="inline-row">
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            onClose();
                            openImagePickerForSlot(issue.slotId, 'local');
                          }}
                        >
                          <Upload size={12} />
                          <span>Carica da disco</span>
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            const next = new Set(excludedIds);
                            next.add(issue.slotId);
                            setExcludedIds(next);
                            void handleRunPreflight(next);
                          }}
                        >
                          <EyeOff size={12} />
                          <span>Escludi slot</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {excludedIds.size > 0 && (
                <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                  <span className="stat-sub">Slot esclusi temporaneamente: {excludedIds.size}</span>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const empty = new Set<string>();
                      setExcludedIds(empty);
                      setPreflight(null);
                    }}
                  >
                    Ripristina tutti
                  </button>
                </div>
              )}

              {error && <div className="notice danger">{error}</div>}
            </div>

            <div className="modal-footer">
              <button className="btn" onClick={onClose}>
                Annulla
              </button>
              <button
                className="btn btn-primary"
                disabled={exporting || checking || state.project.items.length === 0}
                onClick={() => void handleExport()}
              >
                <Download size={14} />
                <span>{exporting ? 'Generazione PNG…' : 'Scarica PNG'}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Nodo offscreen montato 1:1 in pixel per il rendering fedele DOM -> PNG */}
      {open && preflight && (
        <div className="offscreen-export" aria-hidden="true">
          <div
            ref={offscreenStageRef}
            className="export-overscan-stage"
            style={{
              position: 'relative',
              width: `${stageGeom.stageWidth}px`,
              height: `${stageGeom.stageHeight}px`,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: `${stageGeom.offsetX}px`,
                top: `${stageGeom.offsetY}px`,
              }}
            >
              <CollageRenderer
                ref={offscreenRef}
                project={state.project}
                metrics={metrics}
                settings={state.settings}
                localAssetUrls={localAssetUrls}
                overrideUrls={preflight.hydratedUrls}
                ambientBgDataUrlOverride={ambientBgDataUrl}
                excludedSlotIds={excludedIds}
                allowOverflow={bleedEnabled && engine === 'dom'}
                scopeId={`export-${state.project.id}`}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
