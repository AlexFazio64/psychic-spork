import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, EyeOff, Upload } from 'lucide-react';
import {
  downloadPngBlob,
  exportCollageAsPng,
  type ExportEngine,
} from '../export/exportPng.ts';
import {
  evaluateOutputSizeWarning,
  runExportPreflight,
  type PreflightResult,
} from '../export/preflight.ts';
import { useStudio } from '../state/studioContext.tsx';
import { CollageRenderer } from './CollageRenderer.tsx';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExportModal({ open, onClose }: ExportModalProps) {
  const { state, metrics, localAssetUrls, notify, openImagePickerForSlot } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const offscreenRef = useRef<HTMLDivElement>(null);

  const [scale, setScale] = useState(1);
  const [engine, setEngine] = useState<ExportEngine>('dom');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const outW = Math.round(metrics.canvasWidth * scale);
  const outH = Math.round(metrics.canvasHeight * scale);
  const sizeWarning = evaluateOutputSizeWarning(outW, outH);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setPreflight(null);
      setError(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleRunPreflight = async (nextExcluded = excludedIds) => {
    setChecking(true);
    setError(null);
    try {
      const result = await runExportPreflight(
        state.project,
        state.settings,
        metrics.canvasWidth,
        metrics.canvasHeight,
        scale,
        nextExcluded,
      );
      setPreflight(result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore verifica immagini.';
      setError(msg);
      return null;
    } finally {
      setChecking(false);
    }
  };

  const handleExport = async () => {
    if (state.project.items.length === 0) {
      notify('Aggiungi almeno un film prima di esportare.', 'warn');
      return;
    }

    setExporting(true);
    setError(null);
    try {
      const check =
        preflight ??
        (await handleRunPreflight(excludedIds));
      if (!check) return;

      // Attende un frame così il nodo offscreen riceve i data URL hydrated
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const { blob, engineUsed } = await exportCollageAsPng({
        engine,
        node: offscreenRef.current,
        project: state.project,
        metrics,
        hydratedUrls: check.hydratedUrls,
        scale,
        excludedSlotIds: excludedIds,
      });

      downloadPngBlob(blob, state.project.name, check.outputWidth, check.outputHeight);
      notify(
        `PNG lossless scaricato (${check.outputWidth}×${check.outputHeight} px · ${engineUsed}).`,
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
          <CollageRenderer
            ref={offscreenRef}
            project={state.project}
            metrics={metrics}
            settings={state.settings}
            localAssetUrls={localAssetUrls}
            overrideUrls={preflight.hydratedUrls}
            excludedSlotIds={excludedIds}
            scopeId={`export-${state.project.id}`}
          />
        </div>
      )}
    </>
  );
}
