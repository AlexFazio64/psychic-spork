import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, EyeOff, Upload, X } from 'lucide-react';
import {
  downloadExportBlob,
  exportCollageAsImage,
  type ExportFormat,
} from '../export/exportPng.ts';
import {
  computeExportStageGeometry,
  hasPotentialOverflowTransform,
} from '../export/overscan.ts';
import {
  evaluateOutputSizeWarning,
  runExportPreflight,
  type PreflightResult,
} from '../export/preflight.ts';
import { hasActiveCanvasTransform } from '../domain/transform.ts';
import { useStudio } from '../state/studioContext.tsx';
import { NumericField } from './NumericField.tsx';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExportModal({ open, onClose }: ExportModalProps) {
  const { state, metrics, notify, openImagePickerForSlot } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [scale, setScale] = useState(1);
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(0.92);
  const [bleedEnabled, setBleedEnabled] = useState(false);
  const [bleedPx, setBleedPx] = useState(120);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transform = state.project.globalStyle.transform;
  const hasTransform = useMemo(() => hasActiveCanvasTransform(transform), [transform]);
  const hasOverflowTransforms = useMemo(
    () =>
      hasPotentialOverflowTransform(
        state.project.globalStyle.customCss,
        state.project.items,
        transform,
      ),
    [state.project.globalStyle.customCss, state.project.items, transform],
  );

  // Con trasformazione attiva o bleed attivo calcoliamo il bounding box esatto centrato (#61)
  const stageGeom = useMemo(
    () =>
      computeExportStageGeometry({
        canvasWidth: metrics.canvasWidth,
        canvasHeight: metrics.canvasHeight,
        enabled: bleedEnabled || hasTransform,
        bleedPx: bleedEnabled ? bleedPx : 0,
        transform,
      }),
    [metrics.canvasWidth, metrics.canvasHeight, bleedEnabled, bleedPx, hasTransform, transform],
  );

  const outW = Math.round(stageGeom.stageWidth * scale);
  const outH = Math.round(stageGeom.stageHeight * scale);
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
        stageGeom.stageWidth,
        stageGeom.stageHeight,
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
      const check = preflight ?? (await handleRunPreflight(excludedIds));
      if (!check) return;

      const { blob, width, height } = await exportCollageAsImage({
        project: state.project,
        metrics,
        hydratedUrls: check.hydratedUrls,
        scale,
        excludedSlotIds: excludedIds,
        bleedEnabled: bleedEnabled || hasTransform,
        bleedPx: bleedEnabled ? bleedPx : 0,
        format,
        quality,
      });

      downloadExportBlob(blob, state.project.name, width, height, format);
      const label = format === 'png' ? 'PNG lossless' : format === 'webp' ? 'WebP' : 'JPEG';
      const mb = (blob.size / (1024 * 1024)).toFixed(1);
      notify(`${label} scaricato (${width}×${height} px · ${mb} MB).`, 'ok');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Esportazione immagine fallita.');
    } finally {
      setExporting(false);
    }
  };

  const formatLabel = format === 'png' ? 'PNG lossless' : format === 'webp' ? 'WebP' : 'JPEG';

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog compact"
      aria-label="Esporta collage"
      onClose={onClose}
    >
      {open && (
        <div className="modal-inner">
          <div className="modal-header" style={{ alignItems: 'center' }}>
            <h2>Esporta immagine</h2>
            <button
              type="button"
              className="icon-btn bordered"
              aria-label="Chiudi"
              title="Chiudi"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>

          <div className="modal-body scroller">
            <div className="notice info">
              <span>
                Motore <strong>Canvas 2D</strong> · Formato: <strong>{formatLabel}</strong>.
                Risoluzione effettiva centrata:{' '}
                <strong>
                  {outW} × {outH} px
                </strong>{' '}
                ({((outW * outH) / 1_000_000).toFixed(1)} MP).
              </span>
            </div>

            <div className="row-2">
              <label className="field">
                <span className="field-label">Scala risoluzione</span>
                <select
                  className="select"
                  value={scale}
                  onChange={(e) => {
                    setScale(Number(e.target.value));
                    setPreflight(null);
                  }}
                >
                  <option value={0.5}>0.5× (bozza)</option>
                  <option value={1}>
                    1× ({stageGeom.stageWidth}×{stageGeom.stageHeight})
                  </option>
                  <option value={1.5}>1.5×</option>
                  <option value={2}>2× (alta qualità)</option>
                </select>
              </label>

              <label className="field">
                <span className="field-label">Formato</span>
                <select
                  className="select"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ExportFormat)}
                >
                  <option value="png">PNG (massima qualità, trasparente)</option>
                  <option value="webp">WebP (compatto, trasparente)</option>
                  <option value="jpeg">JPEG (leggero, sfondo pieno)</option>
                </select>
              </label>
            </div>

            {format !== 'png' && (
              <label className="field">
                <span className="field-label">
                  <span>Qualità compressione</span>
                  <span>{Math.round(quality * 100)}%</span>
                </span>
                <input
                  type="range"
                  aria-label="Qualità esportazione"
                  min={0.6}
                  max={1}
                  step={0.02}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </label>
            )}

            <section className="section">
              <h3 className="section-title">Margine extra</h3>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={bleedEnabled}
                  onChange={(e) => {
                    setBleedEnabled(e.target.checked);
                    setPreflight(null);
                  }}
                />
                <span>Aggiungi margine trasparente extra</span>
              </label>

              {hasTransform && (
                <p className="field-hint" style={{ margin: 0 }}>
                  Trasformazione attiva: il canvas di export viene automaticamente centrato sul
                  bounding box esatto della griglia inclinata.
                </p>
              )}

              {!hasTransform && hasOverflowTransforms && !bleedEnabled && (
                <div className="notice warn" style={{ fontSize: 11.5 }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Rilevate rotazioni per-slot: attiva il bleed extra per evitare tagli ai bordi.
                  </span>
                </div>
              )}

              {bleedEnabled && (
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
              )}
            </section>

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
                {checking ? 'Verifica immagini…' : 'Verifica immagini e qualità'}
              </button>
            </div>

            {preflight && preflight.issues.length === 0 && (
              <div className="notice ok">
                <span>
                  Tutte le immagini sono pronte per l&apos;export {format.toUpperCase()} alla massima
                  risoluzione.
                </span>
              </div>
            )}

            {preflight && preflight.issues.length > 0 && (
              <section className="section">
                <h3 className="section-title">
                  Problemi rilevati ({preflight.issues.length})
                </h3>
                {preflight.issues.map((issue) => (
                  <div
                    key={issue.slotId}
                    className="notice warn"
                    style={{ flexDirection: 'column', gap: 6 }}
                  >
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
                        <span>Escludi locandina</span>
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
              <span>
                {exporting
                  ? `Generazione ${format.toUpperCase()}…`
                  : `Scarica ${format.toUpperCase()}`}
              </span>
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
