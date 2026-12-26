import { useState } from 'react';
import { Info, Rotate3D } from 'lucide-react';
import { CANVAS_PRESETS, type GridMetrics } from '../../domain/layout.ts';
import { convertUnitValue } from '../../domain/styles.ts';
import {
  CANVAS_TRANSFORM_PRESETS,
  DEFAULT_CANVAS_TRANSFORM,
  type CanvasTransform,
} from '../../domain/transform.ts';
import {
  createUniformSpacing,
  type GlobalStyle,
  type GridConfig,
  type GridLayoutMode,
  type LastRowAlign,
  type SizingMode,
  type SlotFitMode,
} from '../../domain/types.ts';
import type { StudioAction } from '../../state/studioContext.tsx';
import { NumericField, UnitSwitch } from '../NumericField.tsx';
import { PerspectiveGizmo } from './PerspectiveGizmo.tsx';
import { SpacingFourSidesInput } from './SpacingFourSidesInput.tsx';

interface GridLayoutSectionProps {
  grid: GridConfig;
  globalStyle: GlobalStyle;
  metrics: GridMetrics;
  itemCount: number;
  dispatch: React.Dispatch<StudioAction>;
}

const ASPECT_CHIPS = ['2:3', '4:5', '1:1', '16:9'];

const TRANSFORM_PRESET_LABELS: Record<string, string> = {
  none: 'Frontale',
  isometric: 'In prospettiva',
  'tilt-left': 'Sinistra',
  'tilt-right': 'Destra',
};

export function GridLayoutSection({
  grid,
  globalStyle,
  metrics,
  itemCount,
  dispatch,
}: GridLayoutSectionProps) {
  const [showTransformInfo, setShowTransformInfo] = useState(false);
  const showLastRowAlign = metrics.rows > 1 && metrics.emptySlots > 0;
  const showAspectRatioControl =
    grid.sizingMode === 'fixed-slot' ||
    grid.slotFit === 'keep-ratio' ||
    grid.layoutMode === 'auto';
  const aspectLabel =
    grid.sizingMode === 'fixed-canvas' &&
    grid.layoutMode === 'auto' &&
    grid.slotFit === 'fill'
      ? 'Proporzioni guida'
      : 'Proporzioni locandina';

  const t: CanvasTransform = globalStyle.transform ?? DEFAULT_CANVAS_TRANSFORM;
  const isAllZero = (t.rotateX ?? 0) === 0 && (t.rotateY ?? 0) === 0 && (t.rotateZ ?? 0) === 0 && (t.preset === 'none' || !t.axisX);
  const updateAxis = (patch: Partial<Pick<CanvasTransform, 'rotateX' | 'rotateY' | 'rotateZ'>>) => {
    const nextX = patch.rotateX ?? t.rotateX ?? 0;
    const nextY = patch.rotateY ?? t.rotateY ?? 0;
    const nextZ = patch.rotateZ ?? t.rotateZ ?? 0;
    const zero = nextX === 0 && nextY === 0 && nextZ === 0;
    dispatch({
      type: 'UPDATE_GLOBAL_STYLE',
      patch: {
        transform: {
          preset: zero ? 'none' : 'custom',
          rotateX: nextX,
          rotateY: nextY,
          rotateZ: nextZ,
        },
      },
    });
  };

  return (
    <>
      <section className="inspector-section">
        <h3 className="section-title">Formato Grid</h3>

        <div className="field">
          <span className="field-label">Disposizione</span>
          <div className="scope-bar" role="group" aria-label="Disposizione">
            {(
              [
                ['auto', 'Automatica'],
                ['manual', 'Manuale'],
              ] as Array<[GridLayoutMode, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`scope-btn ${grid.layoutMode === val ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { layoutMode: val } })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Dimensionamento</span>
          <div className="scope-bar" role="group" aria-label="Modalità dimensionamento">
            {(
              [
                ['fixed-canvas', 'Grid fissa'],
                ['fixed-slot', 'Locandina fissa'],
              ] as Array<[SizingMode, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`scope-btn ${grid.sizingMode === val ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { sizingMode: val } })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {grid.sizingMode === 'fixed-canvas' && (
          <div className="field">
            <span className="field-label">Adattamento</span>
            <div className="scope-bar" role="group" aria-label="Adattamento locandine nel Grid">
              {(
                [
                  ['keep-ratio', 'Mantieni proporzioni'],
                  ['fill', 'Riempi Grid'],
                ] as Array<[SlotFitMode, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`scope-btn ${grid.slotFit === val ? 'active' : ''}`}
                  onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { slotFit: val } })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="notice info" style={{ fontSize: 11.5 }}>
          <span>
            Output:{' '}
            <strong style={{ fontFamily: 'var(--font-mono)' }}>
              {metrics.canvasWidth} × {metrics.canvasHeight} px
            </strong>{' '}
            · {metrics.cols}×{metrics.rows} ({metrics.slotWidth}×{metrics.slotHeight} px)
          </span>
        </div>

        {metrics.overflowItems > 0 && (
          <div className="notice warn" style={{ fontSize: 11.5 }}>
            <span>
              {metrics.overflowItems} locandina/e fuori dal Grid {metrics.cols}×{metrics.rows}.
              Aumenta righe o colonne oppure passa ad Automatica.
            </span>
          </div>
        )}

        {grid.sizingMode === 'fixed-canvas' && (
          <>
            <div className="field">
              <span className="field-label">Modelli formato</span>
              <select
                className="select"
                aria-label="Modelli formato Grid"
                value=""
                onChange={(e) => {
                  const preset = CANVAS_PRESETS.find((p) => p.label === e.target.value);
                  if (!preset) return;
                  dispatch({
                    type: 'UPDATE_GRID',
                    patch: {
                      canvasWidth: preset.width,
                      canvasHeight: preset.height,
                    },
                  });
                }}
              >
                <option value="">Scegli un modello…</option>
                {CANVAS_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label} · {p.width}×{p.height}
                  </option>
                ))}
              </select>
            </div>

            <div className="row-2 row-2-always">
              <NumericField
                label="Larghezza"
                value={grid.canvasWidth}
                min={100}
                max={16384}
                step={10}
                unitSuffix="px"
                ariaLabel="Larghezza Grid"
                onCommit={(canvasWidth) =>
                  dispatch({ type: 'UPDATE_GRID', patch: { canvasWidth } })
                }
              />
              <NumericField
                label="Altezza"
                value={grid.canvasHeight}
                min={100}
                max={16384}
                step={10}
                unitSuffix="px"
                ariaLabel="Altezza Grid"
                onCommit={(canvasHeight) =>
                  dispatch({ type: 'UPDATE_GRID', patch: { canvasHeight } })
                }
              />
            </div>
          </>
        )}

        {grid.sizingMode === 'fixed-slot' && (
          <div className="row-2 row-2-always">
            <NumericField
              label="Larghezza"
              value={grid.slotWidth}
              min={40}
              max={8192}
              step={10}
              unitSuffix="px"
              ariaLabel="Larghezza locandina"
              onCommit={(slotWidth) =>
                dispatch({ type: 'UPDATE_GRID', patch: { slotWidth } })
              }
            />
            <NumericField
              label="Altezza"
              value={grid.slotHeight}
              min={40}
              max={8192}
              step={10}
              unitSuffix="px"
              ariaLabel="Altezza locandina"
              onCommit={(slotHeight) =>
                dispatch({
                  type: 'UPDATE_GRID',
                  patch: { slotHeight, slotAspectRatio: 'auto' },
                })
              }
            />
          </div>
        )}

        {grid.layoutMode === 'manual' && (
          <div className="row-2 row-2-always">
            <NumericField
              label="Colonne"
              value={grid.columns}
              min={1}
              max={40}
              onCommit={(columns) =>
                dispatch({ type: 'UPDATE_GRID', patch: { columns } })
              }
            />
            <NumericField
              label="Righe"
              value={grid.rows}
              min={1}
              max={40}
              onCommit={(rows) =>
                dispatch({ type: 'UPDATE_GRID', patch: { rows } })
              }
            />
          </div>
        )}

        {showAspectRatioControl && (
          <div className="field">
            <span className="field-label">{aspectLabel}</span>
            <input
              className="input"
              aria-label={aspectLabel}
              value={grid.slotAspectRatio}
              placeholder="2:3"
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_GRID',
                  patch: { slotAspectRatio: e.target.value },
                })
              }
            />
            <div className="filter-chips" style={{ marginTop: 4 }}>
              {(grid.sizingMode === 'fixed-slot'
                ? [...ASPECT_CHIPS, 'auto']
                : ASPECT_CHIPS
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`chip-btn ${grid.slotAspectRatio === r ? 'active' : ''}`}
                  onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { slotAspectRatio: r } })}
                >
                  {r === 'auto' ? 'Libero' : r}
                </button>
              ))}
            </div>
          </div>
        )}

        {showLastRowAlign && (
          <div className="field">
            <span className="field-label">Allinea ultima riga</span>
            <div className="scope-bar cols-3" role="group" aria-label="Allinea ultima riga">
              {(
                [
                  ['start', 'Sinistra'],
                  ['center', 'Centro'],
                  ['end', 'Destra'],
                ] as Array<[LastRowAlign, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`scope-btn ${(grid.lastRowAlign ?? 'start') === value ? 'active' : ''}`}
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_GRID',
                      patch: { lastRowAlign: value },
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {metrics.emptySlots > 0 && itemCount > 0 && !showLastRowAlign && (
          <div className="stat-sub">Posti liberi nel Grid: {metrics.emptySlots}</div>
        )}
      </section>

      <section className="inspector-section">
        <h3 className="section-title">Spazi e margini</h3>

        <div className="field">
          <div className="field-label">
            <span className="field-label-text">
              <span>Spaziatura</span>
              <span className="field-range">
                0–{globalStyle.gapUnit === 'pct' ? '50%' : '500px'}
              </span>
            </span>
            <div className="inline-row" style={{ gap: 4 }}>
              {globalStyle.gapX !== globalStyle.gapY && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ height: 22, padding: '0 6px', fontSize: 10.5 }}
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_GLOBAL_STYLE',
                      patch: { gapY: globalStyle.gapX },
                    })
                  }
                >
                  Distribuisci
                </button>
              )}
              <UnitSwitch
                unit={globalStyle.gapUnit}
                ariaLabel="Unità spaziatura"
                onChange={(nextUnit) => {
                  const maxVal = nextUnit === 'pct' ? 50 : 500;
                  const gapX = Math.min(
                    maxVal,
                    convertUnitValue(globalStyle.gapX, globalStyle.gapUnit, nextUnit, metrics.slotHeight),
                  );
                  const gapY = Math.min(
                    maxVal,
                    convertUnitValue(globalStyle.gapY, globalStyle.gapUnit, nextUnit, metrics.slotHeight),
                  );
                  dispatch({
                    type: 'UPDATE_GLOBAL_STYLE',
                    patch: { gapUnit: nextUnit, gapX, gapY },
                  });
                }}
              />
            </div>
          </div>
          <div className="row-2 row-2-always">
            <NumericField
              label="Orizzontale"
              value={globalStyle.gapX}
              min={0}
              max={globalStyle.gapUnit === 'pct' ? 50 : 500}
              step={globalStyle.gapUnit === 'pct' ? 0.5 : 1}
              allowFloat={globalStyle.gapUnit === 'pct'}
              unitSuffix={globalStyle.gapUnit === 'pct' ? '%' : 'px'}
              ariaLabel="Spaziatura orizzontale"
              onCommit={(gapX) => dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { gapX } })}
            />
            <NumericField
              label="Verticale"
              value={globalStyle.gapY}
              min={0}
              max={globalStyle.gapUnit === 'pct' ? 50 : 500}
              step={globalStyle.gapUnit === 'pct' ? 0.5 : 1}
              allowFloat={globalStyle.gapUnit === 'pct'}
              unitSuffix={globalStyle.gapUnit === 'pct' ? '%' : 'px'}
              ariaLabel="Spaziatura verticale"
              onCommit={(gapY) => dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { gapY } })}
            />
          </div>
        </div>

        <SpacingFourSidesInput
          label="Margine esterno"
          values={globalStyle.outerPadding}
          unit={globalStyle.outerPaddingUnit}
          maxPct={100}
          maxPx={1000}
          ariaPrefix="Margine esterno"
          unitAriaLabel="Unità margine esterno"
          onUniform={() =>
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: { outerPadding: createUniformSpacing(globalStyle.outerPadding.top) },
            })
          }
          onChangeAll={(val) =>
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: { outerPadding: createUniformSpacing(val) },
            })
          }
          onChangeSide={(side, val) =>
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: {
                outerPadding: {
                  ...globalStyle.outerPadding,
                  [side]: val,
                },
              },
            })
          }
          onChangeUnit={(nextUnit) => {
            const maxVal = nextUnit === 'pct' ? 100 : 1000;
            const convertSide = (v: number) =>
              Math.min(
                maxVal,
                convertUnitValue(v, globalStyle.outerPaddingUnit, nextUnit, metrics.slotHeight),
              );
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: {
                outerPaddingUnit: nextUnit,
                outerPadding: {
                  top: convertSide(globalStyle.outerPadding.top),
                  right: convertSide(globalStyle.outerPadding.right),
                  bottom: convertSide(globalStyle.outerPadding.bottom),
                  left: convertSide(globalStyle.outerPadding.left),
                },
              },
            });
          }}
        />

        {grid.sizingMode === 'fixed-canvas' &&
          grid.slotFit === 'keep-ratio' &&
          (metrics.gridOffsetX > 1 || metrics.gridOffsetY > 1) && (
            <p className="field-hint">
              Centrato nel formato fisso: margine effettivo{' '}
              {Math.round(metrics.outerPaddingPx.left + metrics.gridOffsetX)}×
              {Math.round(metrics.outerPaddingPx.top + metrics.gridOffsetY)} px.
            </p>
          )}
      </section>

      <section className="inspector-section">
        <div className="inline-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Rotate3D size={14} />
            <span>Prospettiva</span>
          </h3>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            title="Trascina l'anello o le barre laterali per inclinare o ruotare a scatti di 5°"
            aria-label="Informazioni prospettiva"
            aria-expanded={showTransformInfo}
            onClick={() => setShowTransformInfo((v) => !v)}
          >
            <Info size={13} />
          </button>
        </div>

        {showTransformInfo && (
          <p className="field-hint">
            Trascina l&apos;anello o le barre laterali per ruotare e inclinare a scatti di 5°.
            Doppio clic per azzerare un asse.
          </p>
        )}

        <div className="filter-chips" role="group" aria-label="Modelli prospettiva">
          {CANVAS_TRANSFORM_PRESETS.filter((p) => p.id !== 'rotate-tilt').map((p) => {
            const activePreset = globalStyle.transform?.preset ?? 'none';
            const isActive = p.id === 'none' ? isAllZero : activePreset === p.id;
            const label = TRANSFORM_PRESET_LABELS[p.id] ?? p.label;
            return (
              <button
                key={p.id}
                type="button"
                className={`chip-btn ${isActive ? 'active' : ''}`}
                style={
                  isActive
                    ? {
                        background: 'var(--accent)',
                        color: 'var(--accent-ink)',
                        borderColor: 'var(--accent)',
                      }
                    : undefined
                }
                onClick={() =>
                  dispatch({
                    type: 'UPDATE_GLOBAL_STYLE',
                    patch: { transform: { ...p.transform } },
                  })
                }
              >
                {label}
              </button>
            );
          })}
        </div>

        <PerspectiveGizmo
          transform={t}
          aspectRatio={metrics.canvasWidth / Math.max(1, metrics.canvasHeight)}
          onUpdateAxis={updateAxis}
        />
      </section>
    </>
  );
}
