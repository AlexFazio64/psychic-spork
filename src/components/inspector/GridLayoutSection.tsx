import { Rotate3D, RotateCcw } from 'lucide-react';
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
import { SpacingFourSidesInput } from './SpacingFourSidesInput.tsx';

interface GridLayoutSectionProps {
  grid: GridConfig;
  globalStyle: GlobalStyle;
  metrics: GridMetrics;
  itemCount: number;
  dispatch: React.Dispatch<StudioAction>;
}

const ASPECT_CHIPS = ['2:3', '4:5', '1:1', '16:9'];

export function GridLayoutSection({
  grid,
  globalStyle,
  metrics,
  itemCount,
  dispatch,
}: GridLayoutSectionProps) {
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
  const updateAxis = (patch: Partial<Pick<CanvasTransform, 'rotateX' | 'rotateY' | 'rotateZ'>>) => {
    dispatch({
      type: 'UPDATE_GLOBAL_STYLE',
      patch: {
        transform: {
          preset: 'custom',
          rotateX: patch.rotateX ?? t.rotateX ?? 0,
          rotateY: patch.rotateY ?? t.rotateY ?? 0,
          rotateZ: patch.rotateZ ?? t.rotateZ ?? 0,
        },
      },
    });
  };

  return (
    <>
      <section className="inspector-section">
        <h3 className="section-title">Formato tela</h3>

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
                ['fixed-canvas', 'Tela fissa'],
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
            <div className="scope-bar" role="group" aria-label="Adattamento locandine nella tela">
              {(
                [
                  ['keep-ratio', 'Mantieni proporzioni'],
                  ['fill', 'Riempi tela'],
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
              {metrics.overflowItems} locandina/e fuori dalla tela {metrics.cols}×{metrics.rows}.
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
                aria-label="Modelli formato tela"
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
                    {p.label} — {p.width}×{p.height}
                  </option>
                ))}
              </select>
            </div>

            <div className="row-2">
              <NumericField
                label="Larghezza"
                value={grid.canvasWidth}
                min={100}
                max={16384}
                step={10}
                unitSuffix="px"
                ariaLabel="Larghezza tela"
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
                ariaLabel="Altezza tela"
                onCommit={(canvasHeight) =>
                  dispatch({ type: 'UPDATE_GRID', patch: { canvasHeight } })
                }
              />
            </div>
          </>
        )}

        {grid.sizingMode === 'fixed-slot' && (
          <div className="row-2">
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
          <div className="row-2">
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
          <div className="stat-sub">Posti liberi nella tela: {metrics.emptySlots}</div>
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
                Uniforma
              </button>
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
          <div className="row-2">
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
      </section>

      <section className="inspector-section">
        <div className="inline-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Rotate3D size={14} />
            <span>Prospettiva</span>
          </h3>
          {globalStyle.transform && globalStyle.transform.preset !== 'none' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_GLOBAL_STYLE',
                  patch: { transform: { ...DEFAULT_CANVAS_TRANSFORM } },
                })
              }
            >
              <RotateCcw size={12} />
              <span>Azzera</span>
            </button>
          )}
        </div>

        <div className="filter-chips" role="group" aria-label="Modelli prospettiva">
          {CANVAS_TRANSFORM_PRESETS.map((p) => {
            const activePreset = globalStyle.transform?.preset ?? 'none';
            return (
              <button
                key={p.id}
                type="button"
                className={`chip-btn ${activePreset === p.id ? 'active' : ''}`}
                onClick={() =>
                  dispatch({
                    type: 'UPDATE_GLOBAL_STYLE',
                    patch: { transform: { ...p.transform } },
                  })
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="field" style={{ gap: 8 }}>
          <label className="field">
            <span className="field-label">
              <span>Inclinazione alto/basso</span>
              <span className="field-range">{t.rotateX}°</span>
            </span>
            <input
              type="range"
              aria-label="Inclinazione alto/basso"
              min={-70}
              max={70}
              value={t.rotateX}
              onChange={(e) => updateAxis({ rotateX: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            <span className="field-label">
              <span>Inclinazione sinistra/destra</span>
              <span className="field-range">{t.rotateY}°</span>
            </span>
            <input
              type="range"
              aria-label="Inclinazione sinistra/destra"
              min={-70}
              max={70}
              value={t.rotateY}
              onChange={(e) => updateAxis({ rotateY: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            <span className="field-label">
              <span>Rotazione</span>
              <span className="field-range">{t.rotateZ}°</span>
            </span>
            <input
              type="range"
              aria-label="Rotazione tela"
              min={-180}
              max={180}
              value={t.rotateZ}
              onChange={(e) => updateAxis({ rotateZ: Number(e.target.value) })}
            />
          </label>
        </div>
      </section>
    </>
  );
}
