import { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Grid3X3,
  Image as ImageIcon,
  Italic,
  Paintbrush,
  Rotate3D,
  RotateCcw,
} from 'lucide-react';
import {
  DOMINANT_COLOR_ALGORITHMS,
  getDominantColorAlgorithmHint,
} from '../domain/colorSort.ts';
import { GOOGLE_FONT_GROUPS } from '../domain/fonts.ts';
import { CANVAS_PRESETS } from '../domain/layout.ts';
import { convertUnitValue, hasStyleOverride, resolveSlotStyle } from '../domain/styles.ts';
import {
  CANVAS_TRANSFORM_PRESETS,
  DEFAULT_CANVAS_TRANSFORM,
  type CanvasTransform,
} from '../domain/transform.ts';
import {
  createUniformRadius,
  createUniformSpacing,
  type BackgroundStyle,
  type BorderLineStyle,
  type CaptionFontFamily,
  type CaptionFontWeight,
  type CaptionStyle,
  type DominantColorAlgorithm,
  type GridLayoutMode,
  type LastRowAlign,
  type ObjectFitMode,
  type ShadowPreset,
  type SizeUnit,
  type SizingMode,
  type SlotFitMode,
  type YearBadgeFormat,
  type YearBadgePosition,
  type YearBadgeStyle,
} from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';
import { FontPreviewChip } from './FontPreviewChip.tsx';
import { NumericField, NumericInput, UnitSwitch } from './NumericField.tsx';

export type InspectorTab = 'grid' | 'style';

export interface InspectorJumpRequest {
  tab: InspectorTab;
  scope?: 'global' | 'slot';
  nonce: number;
}

const POSITIONS = [
  '0% 0%', '50% 0%', '100% 0%',
  '0% 50%', '50% 50%', '100% 50%',
  '0% 100%', '50% 100%', '100% 100%',
];

interface RightInspectorProps {
  jumpRequest?: InspectorJumpRequest | null;
}

export function RightInspector({ jumpRequest }: RightInspectorProps) {
  const { state, metrics, selectedSlot, dispatch, openImagePickerForSlot } = useStudio();
  const [tab, setTab] = useState<InspectorTab>('grid');
  const [scope, setScope] = useState<'global' | 'slot'>('global');

  useEffect(() => {
    if (!jumpRequest) return;
    setTab(jumpRequest.tab);
    if (jumpRequest.scope) setScope(jumpRequest.scope);
  }, [jumpRequest]);

  const { grid, globalStyle } = state.project;
  const effectiveScope = scope === 'slot' && selectedSlot ? 'slot' : 'global';
  const resolvedSelected = selectedSlot
    ? resolveSlotStyle(globalStyle, selectedSlot.styleOverride, metrics.slotHeight)
    : null;
  const slotHasOverride = selectedSlot ? hasStyleOverride(selectedSlot.styleOverride) : false;

  const updateBackground = (target: 'canvas' | 'slot', patch: Partial<BackgroundStyle>) => {
    if (target === 'canvas') {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { background: { ...globalStyle.background, ...patch } },
      });
      return;
    }
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { slotBackground: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { slotBackground: { ...globalStyle.slotBackground, ...patch } },
      });
    }
  };

  const activeSlotBg =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotBackground
      : globalStyle.slotBackground;
  const activeSlotPad =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotPadding
      : globalStyle.slotPadding;
  const activeSlotPadUnit: SizeUnit =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotPaddingUnit
      : globalStyle.slotPaddingUnit;
  const activeBorder =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.border : globalStyle.border;
  const activeShadow =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.shadow : globalStyle.shadow;
  const activeOpacity =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.opacity : globalStyle.opacity;
  const activeFit =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.objectFit : globalStyle.objectFit;
  const activePos =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.objectPosition
      : globalStyle.objectPosition;
  const activeCaption =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.caption : globalStyle.caption;
  const activeYearBadge =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.yearBadge : globalStyle.yearBadge;
  const yearMode: 'hidden' | 'inline' | 'badge' = activeYearBadge.enabled
    ? 'badge'
    : activeCaption.showYear
      ? 'inline'
      : 'hidden';

  const updateYearBadge = (patch: Partial<YearBadgeStyle>) => {
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { yearBadge: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { yearBadge: { ...globalStyle.yearBadge, ...patch } },
      });
    }
  };

  const updateCaptionPatch = (patch: Partial<CaptionStyle>) => {
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { caption: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { caption: { ...globalStyle.caption, ...patch } },
      });
    }
  };

  return (
    <aside className="inspector" aria-label="Ispettore griglia e stile">
      <div className="panel-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'grid'}
          className={`panel-tab ${tab === 'grid' ? 'active' : ''}`}
          onClick={() => setTab('grid')}
        >
          <Grid3X3 size={13} />
          <span>Griglia</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'style'}
          className={`panel-tab ${tab === 'style' ? 'active' : ''}`}
          onClick={() => setTab('style')}
        >
          <Paintbrush size={13} />
          <span>Stile</span>
        </button>
      </div>

      <div className="panel-body scroller">
        {tab === 'grid' && (
          <>
            <section className="section">
              <h3 className="section-title">Disposizione e dimensionamento</h3>

              <div className="field">
                <span className="field-label">Disposizione griglia</span>
                <div className="scope-bar" role="group" aria-label="Disposizione griglia">
                  {(
                    [
                      ['auto', 'Auto (righe × colonne)'],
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
                <div className="scope-bar" role="group" aria-label="Modalità dimensionamento griglia">
                  {(
                    [
                      ['fixed-canvas', 'Canvas fisso'],
                      ['fixed-slot', 'Slot fisso'],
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
                  <span className="field-label">Adattamento slot nel canvas</span>
                  <div className="scope-bar" role="group" aria-label="Adattamento slot nel canvas">
                    {(
                      [
                        ['keep-ratio', 'Mantieni ratio slot'],
                        ['fill', 'Riempi canvas'],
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
                  Output: <strong>{metrics.canvasWidth} × {metrics.canvasHeight} px</strong> ·{' '}
                  {metrics.cols}×{metrics.rows} ({metrics.slotWidth}×{metrics.slotHeight} px/slot)
                </span>
              </div>

              {metrics.overflowItems > 0 && (
                <div className="notice warn" style={{ fontSize: 11.5 }}>
                  <span>
                    {metrics.overflowItems} slot eccedono la griglia {metrics.cols}×{metrics.rows} e
                    non saranno visibili finché non aumenti righe/colonne o attivi Auto.
                  </span>
                </div>
              )}
              {metrics.emptySlots > 0 && state.project.items.length > 0 && (
                <div className="stat-sub">
                  Celle libere nella griglia: {metrics.emptySlots}
                </div>
              )}

              <div className="field">
                <span className="field-label">Allineamento ultima riga</span>
                <div className="filter-chips" role="group" aria-label="Allineamento ultima riga">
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
                      className={`chip-btn ${(grid.lastRowAlign ?? 'start') === value ? 'active' : ''}`}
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
            </section>

            <section className="section">
              <h3 className="section-title">Dimensioni</h3>

              {grid.sizingMode === 'fixed-canvas' && (
                <>
                  <div className="field">
                    <span className="field-label">Preset dimensioni canvas</span>
                    <select
                      className="select"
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
                      <option value="">Applica preset…</option>
                      {CANVAS_PRESETS.map((p) => (
                        <option key={p.label} value={p.label}>
                          {p.label} — {p.width}×{p.height}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="row-2">
                    <NumericField
                      label="Canvas L"
                      value={grid.canvasWidth}
                      min={100}
                      max={16384}
                      step={10}
                      unitSuffix="px"
                      onCommit={(canvasWidth) =>
                        dispatch({ type: 'UPDATE_GRID', patch: { canvasWidth } })
                      }
                    />
                    <NumericField
                      label="Canvas H"
                      value={grid.canvasHeight}
                      min={100}
                      max={16384}
                      step={10}
                      unitSuffix="px"
                      onCommit={(canvasHeight) =>
                        dispatch({ type: 'UPDATE_GRID', patch: { canvasHeight } })
                      }
                    />
                  </div>
                </>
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

              {grid.sizingMode === 'fixed-canvas' &&
                (grid.slotFit === 'keep-ratio' || grid.layoutMode === 'auto') && (
                  <div className="field">
                    <span className="field-label">Ratio singolo slot</span>
                    <input
                      className="input"
                      aria-label="Ratio singolo slot"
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
                      {['2:3', '4:5', '1:1', '16:9'].map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={`chip-btn ${grid.slotAspectRatio === r ? 'active' : ''}`}
                          onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { slotAspectRatio: r } })}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {grid.sizingMode === 'fixed-slot' && (
                <>
                  <div className="row-2">
                    <NumericField
                      label="Slot L"
                      value={grid.slotWidth}
                      min={40}
                      max={8192}
                      step={10}
                      unitSuffix="px"
                      onCommit={(slotWidth) =>
                        dispatch({ type: 'UPDATE_GRID', patch: { slotWidth } })
                      }
                    />
                    <NumericField
                      label="Slot H"
                      value={grid.slotHeight}
                      min={40}
                      max={8192}
                      step={10}
                      unitSuffix="px"
                      onCommit={(slotHeight) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { slotHeight, slotAspectRatio: 'auto' },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <span className="field-label">Aspect ratio slot rapido</span>
                    <div className="filter-chips">
                      {['2:3', '4:5', '1:1', '16:9', 'auto'].map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={`chip-btn ${grid.slotAspectRatio === r ? 'active' : ''}`}
                          onClick={() => dispatch({ type: 'UPDATE_GRID', patch: { slotAspectRatio: r } })}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </section>

            <section className="section">
              <div className="inline-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>
                  <Rotate3D size={13} />
                  <span>Inclinazione e rotazione</span>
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
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="filter-chips" role="group" aria-label="Preset inclinazione griglia">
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

              {typeof globalStyle.transform?.angle === 'number' && globalStyle.transform.angle !== 0 && (
                <p className="field-hint" style={{ margin: 0 }}>
                  Proiezione ortografica attiva ({globalStyle.transform.angle}° su asse{' '}
                  {globalStyle.transform.axisX ?? 0}, {globalStyle.transform.axisY ?? 0},{' '}
                  {globalStyle.transform.axisZ ?? 0}). Muovi gli slider per personalizzare X/Y/Z.
                </p>
              )}

              {(() => {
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
                  <div className="field" style={{ gap: 8 }}>
                    <label className="field">
                      <span className="field-label">
                        <span>Inclinazione X</span>
                        <span>{t.rotateX}°</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Inclinazione asse X"
                        min={-70}
                        max={70}
                        value={t.rotateX}
                        onChange={(e) => updateAxis({ rotateX: Number(e.target.value) })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        <span>Inclinazione Y</span>
                        <span>{t.rotateY}°</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Inclinazione asse Y"
                        min={-70}
                        max={70}
                        value={t.rotateY}
                        onChange={(e) => updateAxis({ rotateY: Number(e.target.value) })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        <span>Rotazione Z</span>
                        <span>{t.rotateZ}°</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Rotazione asse Z"
                        min={-180}
                        max={180}
                        value={t.rotateZ}
                        onChange={(e) => updateAxis({ rotateZ: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                );
              })()}
            </section>

            <section className="section">
              <h3 className="section-title">Spaziatura e sfondo canvas</h3>

              <div className="field">
                <div className="field-label">
                  <span className="field-label-text">
                    <span>Gap griglia</span>
                    <span className="field-range">
                      0–{globalStyle.gapUnit === 'pct' ? '50%' : '500px'}
                    </span>
                  </span>
                  <UnitSwitch
                    unit={globalStyle.gapUnit}
                    ariaLabel="Unità gap griglia"
                    onChange={(nextUnit) => {
                      const maxVal = nextUnit === 'pct' ? 50 : 500;
                      const gapX = Math.min(
                        maxVal,
                        convertUnitValue(
                          globalStyle.gapX,
                          globalStyle.gapUnit,
                          nextUnit,
                          metrics.slotHeight,
                        ),
                      );
                      const gapY = Math.min(
                        maxVal,
                        convertUnitValue(
                          globalStyle.gapY,
                          globalStyle.gapUnit,
                          nextUnit,
                          metrics.slotHeight,
                        ),
                      );
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { gapUnit: nextUnit, gapX, gapY },
                      });
                    }}
                  />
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
                    ariaLabel="Gap orizzontale"
                    onCommit={(gapX) =>
                      dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { gapX } })
                    }
                  />
                  <NumericField
                    label="Verticale"
                    value={globalStyle.gapY}
                    min={0}
                    max={globalStyle.gapUnit === 'pct' ? 50 : 500}
                    step={globalStyle.gapUnit === 'pct' ? 0.5 : 1}
                    allowFloat={globalStyle.gapUnit === 'pct'}
                    unitSuffix={globalStyle.gapUnit === 'pct' ? '%' : 'px'}
                    ariaLabel="Gap verticale"
                    onCommit={(gapY) =>
                      dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { gapY } })
                    }
                  />
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span className="field-label-text">
                    <span>Margine esterno</span>
                    <span className="field-range">
                      0–{globalStyle.outerPaddingUnit === 'pct' ? '100%' : '1000px'}
                    </span>
                  </span>
                  <div className="inline-row" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ height: 20, padding: '0 5px', fontSize: 10.5 }}
                      onClick={() =>
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { outerPadding: createUniformSpacing(globalStyle.outerPadding.top) },
                        })
                      }
                    >
                      Uniforma
                    </button>
                    <UnitSwitch
                      unit={globalStyle.outerPaddingUnit}
                      ariaLabel="Unità margine esterno"
                      onChange={(nextUnit) => {
                        const maxVal = nextUnit === 'pct' ? 100 : 1000;
                        const convertSide = (v: number) =>
                          Math.min(
                            maxVal,
                            convertUnitValue(
                              v,
                              globalStyle.outerPaddingUnit,
                              nextUnit,
                              metrics.slotHeight,
                            ),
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
                  </div>
                </div>
                <div className="row-4">
                  {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                    <NumericInput
                      key={side}
                      value={globalStyle.outerPadding[side]}
                      min={0}
                      max={globalStyle.outerPaddingUnit === 'pct' ? 100 : 1000}
                      step={globalStyle.outerPaddingUnit === 'pct' ? 0.5 : 1}
                      allowFloat={globalStyle.outerPaddingUnit === 'pct'}
                      title={side}
                      ariaLabel={`Padding canvas ${side}`}
                      onCommit={(val) =>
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
                    />
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">Sfondo collage</span>
                <select
                  className="select"
                  value={globalStyle.background.type}
                  onChange={(e) => {
                    const nextType = e.target.value as BackgroundStyle['type'];
                    if (nextType === 'ambient-blur') {
                      updateBackground('canvas', {
                        type: nextType,
                        ambientBlur: globalStyle.background.ambientBlur ?? 65,
                        ambientSaturation: globalStyle.background.ambientSaturation ?? 120,
                        ambientBrightness: globalStyle.background.ambientBrightness ?? 55,
                        ambientAlgorithm: globalStyle.background.ambientAlgorithm ?? 'balanced',
                      });
                    } else {
                      updateBackground('canvas', { type: nextType });
                    }
                  }}
                >
                  <option value="solid">Tinta unita</option>
                  <option value="ambient-blur">Colori dominanti blur (Ambient)</option>
                  <option value="transparent">Trasparente (PNG alfa)</option>
                  <option value="linear-gradient">Gradiente lineare</option>
                  <option value="radial-gradient">Gradiente radiale</option>
                </select>
              </div>

              {(globalStyle.background.type === 'solid' ||
                globalStyle.background.type === 'ambient-blur') && (
                <div className="field">
                  {globalStyle.background.type === 'ambient-blur' && (
                    <span className="field-label">Colore base / fallback</span>
                  )}
                  <div className="color-input-wrap">
                    <input
                      className="color-swatch"
                      type="color"
                      value={globalStyle.background.color}
                      onChange={(e) => updateBackground('canvas', { color: e.target.value })}
                    />
                    <input
                      className="input"
                      value={globalStyle.background.color}
                      onChange={(e) => updateBackground('canvas', { color: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {globalStyle.background.type === 'ambient-blur' && (
                <div className="field" style={{ gap: 8 }}>
                  <label className="field">
                    <span className="field-label">Algoritmo colore</span>
                    <select
                      className="select"
                      aria-label="Algoritmo colore dominante ambient"
                      value={globalStyle.background.ambientAlgorithm ?? 'balanced'}
                      onChange={(e) =>
                        updateBackground('canvas', {
                          ambientAlgorithm: e.target.value as DominantColorAlgorithm,
                        })
                      }
                    >
                      {DOMINANT_COLOR_ALGORITHMS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="field-hint" style={{ margin: 0 }}>
                    {getDominantColorAlgorithmHint(
                      globalStyle.background.ambientAlgorithm ?? 'balanced',
                    )}
                  </p>
                  <label className="field">
                    <span className="field-label">
                      <span>Sfocatura ambient</span>
                      <span>{globalStyle.background.ambientBlur ?? 65}%</span>
                    </span>
                    <input
                      type="range"
                      aria-label="Sfocatura sfondo ambient"
                      min={0}
                      max={100}
                      value={globalStyle.background.ambientBlur ?? 65}
                      onChange={(e) =>
                        updateBackground('canvas', { ambientBlur: Number(e.target.value) })
                      }
                    />
                  </label>
                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">
                        <span>Saturazione</span>
                        <span>{globalStyle.background.ambientSaturation ?? 120}%</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Saturazione sfondo ambient"
                        min={0}
                        max={200}
                        step={5}
                        value={globalStyle.background.ambientSaturation ?? 120}
                        onChange={(e) =>
                          updateBackground('canvas', {
                            ambientSaturation: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        <span>Luminosità</span>
                        <span>{globalStyle.background.ambientBrightness ?? 55}%</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Luminosità sfondo ambient"
                        min={20}
                        max={130}
                        step={5}
                        value={globalStyle.background.ambientBrightness ?? 55}
                        onChange={(e) =>
                          updateBackground('canvas', {
                            ambientBrightness: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                  <p className="field-hint" style={{ margin: 0 }}>
                    Estratto da anteprime leggere (w185) su Web Worker / OffscreenCanvas.
                  </p>
                </div>
              )}

              {(globalStyle.background.type === 'linear-gradient' ||
                globalStyle.background.type === 'radial-gradient') && (
                <div className="row-2">
                  <div className="color-input-wrap">
                    <input
                      className="color-swatch"
                      type="color"
                      value={globalStyle.background.gradientFrom}
                      onChange={(e) =>
                        updateBackground('canvas', { gradientFrom: e.target.value })
                      }
                    />
                    <input
                      className="input"
                      value={globalStyle.background.gradientFrom}
                      onChange={(e) =>
                        updateBackground('canvas', { gradientFrom: e.target.value })
                      }
                    />
                  </div>
                  <div className="color-input-wrap">
                    <input
                      className="color-swatch"
                      type="color"
                      value={globalStyle.background.gradientTo}
                      onChange={(e) =>
                        updateBackground('canvas', { gradientTo: e.target.value })
                      }
                    />
                    <input
                      className="input"
                      value={globalStyle.background.gradientTo}
                      onChange={(e) =>
                        updateBackground('canvas', { gradientTo: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              {globalStyle.background.type === 'linear-gradient' && (
                <label className="field">
                  <span className="field-label">
                    <span>Angolo gradiente</span>
                    <span>{globalStyle.background.gradientAngle}°</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={globalStyle.background.gradientAngle}
                    onChange={(e) =>
                      updateBackground('canvas', { gradientAngle: Number(e.target.value) })
                    }
                  />
                </label>
              )}
            </section>
          </>
        )}

        {tab === 'style' && (
          <>
            <div className="scope-bar" role="group" aria-label="Ambito stile">
              <button
                className={`scope-btn ${effectiveScope === 'global' ? 'active' : ''}`}
                onClick={() => setScope('global')}
              >
                Globale
              </button>
              <button
                className={`scope-btn ${effectiveScope === 'slot' ? 'active' : ''}`}
                disabled={!selectedSlot}
                onClick={() => setScope('slot')}
              >
                Slot selezionato {slotHasOverride ? '•' : ''}
              </button>
            </div>

            {effectiveScope === 'slot' && selectedSlot && (
              <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    openImagePickerForSlot(
                      selectedSlot.slotId,
                      selectedSlot.tmdb ? 'tmdb' : selectedSlot.image?.kind === 'remote' ? 'remote' : 'local',
                    )
                  }
                >
                  <ImageIcon size={13} />
                  <span>Cambia locandina</span>
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => dispatch({ type: 'RESET_SLOT_OVERRIDE', slotId: selectedSlot.slotId })}
                >
                  <RotateCcw size={12} />
                  <span>Reset override</span>
                </button>
              </div>
            )}

            <section className="section">
              <h3 className="section-title">Sfondo e padding slot</h3>
              <select
                className="select"
                value={activeSlotBg.type === 'ambient-blur' ? 'solid' : activeSlotBg.type}
                onChange={(e) =>
                  updateBackground('slot', { type: e.target.value as BackgroundStyle['type'] })
                }
              >
                <option value="solid">Tinta unita</option>
                <option value="transparent">Trasparente</option>
                <option value="linear-gradient">Gradiente lineare</option>
                <option value="radial-gradient">Gradiente radiale</option>
              </select>

              {(activeSlotBg.type === 'solid' || activeSlotBg.type === 'ambient-blur') && (
                <div className="color-input-wrap">
                  <input
                    className="color-swatch"
                    type="color"
                    value={activeSlotBg.color}
                    onChange={(e) => updateBackground('slot', { color: e.target.value })}
                  />
                  <input
                    className="input"
                    value={activeSlotBg.color}
                    onChange={(e) => updateBackground('slot', { color: e.target.value })}
                  />
                </div>
              )}

              {(activeSlotBg.type === 'linear-gradient' ||
                activeSlotBg.type === 'radial-gradient') && (
                <div className="row-2">
                  <div className="color-input-wrap">
                    <input
                      className="color-swatch"
                      type="color"
                      value={activeSlotBg.gradientFrom}
                      onChange={(e) =>
                        updateBackground('slot', { gradientFrom: e.target.value })
                      }
                    />
                    <input
                      className="input"
                      value={activeSlotBg.gradientFrom}
                      onChange={(e) =>
                        updateBackground('slot', { gradientFrom: e.target.value })
                      }
                    />
                  </div>
                  <div className="color-input-wrap">
                    <input
                      className="color-swatch"
                      type="color"
                      value={activeSlotBg.gradientTo}
                      onChange={(e) =>
                        updateBackground('slot', { gradientTo: e.target.value })
                      }
                    />
                    <input
                      className="input"
                      value={activeSlotBg.gradientTo}
                      onChange={(e) =>
                        updateBackground('slot', { gradientTo: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              {activeSlotBg.type === 'linear-gradient' && (
                <label className="field">
                  <span className="field-label">
                    <span>Angolo gradiente</span>
                    <span>{activeSlotBg.gradientAngle}°</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={activeSlotBg.gradientAngle}
                    onChange={(e) =>
                      updateBackground('slot', { gradientAngle: Number(e.target.value) })
                    }
                  />
                </label>
              )}

              <div className="field">
                <div className="field-label">
                  <span className="field-label-text">
                    <span>Padding interno</span>
                    <span className="field-range">
                      0–{activeSlotPadUnit === 'pct' ? '45%' : '400px'}
                    </span>
                  </span>
                  <UnitSwitch
                    unit={activeSlotPadUnit}
                    ariaLabel="Unità padding interno slot"
                    onChange={(nextUnit) => {
                      const maxVal = nextUnit === 'pct' ? 45 : 400;
                      const conv = (v: number) =>
                        Math.min(
                          maxVal,
                          convertUnitValue(v, activeSlotPadUnit, nextUnit, metrics.slotHeight),
                        );
                      const nextPad = {
                        top: conv(activeSlotPad.top),
                        right: conv(activeSlotPad.right),
                        bottom: conv(activeSlotPad.bottom),
                        left: conv(activeSlotPad.left),
                      };
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { slotPadding: nextPad, slotPaddingUnit: nextUnit },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { slotPadding: nextPad, slotPaddingUnit: nextUnit },
                        });
                      }
                    }}
                  />
                </div>
                <div className="row-4">
                  {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                    <NumericInput
                      key={side}
                      value={activeSlotPad[side]}
                      min={0}
                      max={activeSlotPadUnit === 'pct' ? 45 : 400}
                      step={activeSlotPadUnit === 'pct' ? 0.5 : 1}
                      allowFloat={activeSlotPadUnit === 'pct'}
                      title={side}
                      ariaLabel={`Padding interno slot ${side}`}
                      onCommit={(val) => {
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: {
                              slotPadding: { ...activeSlotPad, [side]: val },
                              slotPaddingUnit: activeSlotPadUnit,
                            },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { slotPadding: { ...globalStyle.slotPadding, [side]: val } },
                          });
                        }
                      }}
                    />
                  ))}
                </div>
              </div>
            </section>

            <section className="section">
              <h3 className="section-title">Bordi, angoli e ombra</h3>
              <div className="field">
                <span className="field-label">Preset rapidi</span>
                <div className="inline-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  {(
                    [
                      {
                        label: 'Pulito',
                        border: { width: 0, style: 'solid' as BorderLineStyle, opacity: 1 },
                        shadow: 'none' as ShadowPreset,
                      },
                      {
                        label: 'Hairline',
                        border: {
                          width: 1,
                          style: 'solid' as BorderLineStyle,
                          color: '#ffffff',
                          opacity: 0.22,
                        },
                        shadow: 'soft' as ShadowPreset,
                      },
                      {
                        label: 'Cornice',
                        border: {
                          width: 3,
                          style: 'solid' as BorderLineStyle,
                          color: '#f5f2eb',
                          opacity: 0.9,
                        },
                        shadow: 'medium' as ShadowPreset,
                      },
                      {
                        label: 'Elevato',
                        border: {
                          width: 1,
                          style: 'solid' as BorderLineStyle,
                          color: '#ffffff',
                          opacity: 0.14,
                        },
                        shadow: 'float' as ShadowPreset,
                      },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: {
                              border: preset.border,
                              shadow: preset.shadow,
                            },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: {
                              border: {
                                ...globalStyle.border,
                                ...preset.border,
                              },
                              shadow: preset.shadow,
                            },
                          });
                        }
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="row-2">
                <NumericField
                  label="Spessore"
                  value={activeBorder.width}
                  min={0}
                  max={100}
                  unitSuffix="px"
                  ariaLabel="Spessore bordo"
                  onCommit={(width) => {
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { border: { width } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { border: { ...globalStyle.border, width } },
                      });
                    }
                  }}
                />
                <label className="field">
                  <span className="field-label">Stile bordo</span>
                  <select
                    className="select"
                    value={activeBorder.style}
                    onChange={(e) => {
                      const style = e.target.value as BorderLineStyle;
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { border: { style } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { border: { ...globalStyle.border, style } },
                        });
                      }
                    }}
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                    <option value="double">Double</option>
                    <option value="none">Nessuno</option>
                  </select>
                </label>
              </div>

              <div className="color-input-wrap">
                <input
                  className="color-swatch"
                  type="color"
                  value={activeBorder.color}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { border: { color } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { border: { ...globalStyle.border, color } },
                      });
                    }
                  }}
                />
                <input
                  className="input"
                  value={activeBorder.color}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { border: { color } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { border: { ...globalStyle.border, color } },
                      });
                    }
                  }}
                />
              </div>

              <label className="field">
                <span className="field-label">
                  <span>Opacità bordo</span>
                  <span>{Math.round((activeBorder.opacity ?? 1) * 100)}%</span>
                </span>
                <input
                  type="range"
                  aria-label="Opacità bordo"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activeBorder.opacity ?? 1}
                  onChange={(e) => {
                    const opacity = Number(e.target.value);
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { border: { opacity } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { border: { ...globalStyle.border, opacity } },
                      });
                    }
                  }}
                />
              </label>

              <div className="field">
                <div className="field-label">
                  <span className="field-label-text">
                    <span>Border radius</span>
                    <span className="field-range">
                      0–{activeBorder.radiusUnit === 'pct' ? '50%' : '300px'}
                    </span>
                  </span>
                  <UnitSwitch
                    unit={activeBorder.radiusUnit}
                    ariaLabel="Unità border radius"
                    onChange={(nextUnit) => {
                      const maxVal = nextUnit === 'pct' ? 50 : 300;
                      const conv = (v: number) =>
                        Math.min(
                          maxVal,
                          convertUnitValue(v, activeBorder.radiusUnit, nextUnit, metrics.slotHeight),
                        );
                      const nextRadius = {
                        topLeft: conv(activeBorder.radius.topLeft),
                        topRight: conv(activeBorder.radius.topRight),
                        bottomRight: conv(activeBorder.radius.bottomRight),
                        bottomLeft: conv(activeBorder.radius.bottomLeft),
                      };
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { border: { radius: nextRadius, radiusUnit: nextUnit } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: {
                            border: { ...globalStyle.border, radius: nextRadius, radiusUnit: nextUnit },
                          },
                        });
                      }
                    }}
                  />
                </div>
                <div className="inline-row" style={{ gap: 8 }}>
                  <input
                    style={{ flex: 1, minWidth: 0 }}
                    type="range"
                    aria-label="Slider border radius"
                    min={0}
                    max={activeBorder.radiusUnit === 'pct' ? 25 : 120}
                    step={activeBorder.radiusUnit === 'pct' ? 0.5 : 1}
                    value={Math.min(
                      activeBorder.radiusUnit === 'pct' ? 25 : 120,
                      activeBorder.radius.topLeft,
                    )}
                    onChange={(e) => {
                      const radius = createUniformRadius(Number(e.target.value));
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { border: { radius, radiusUnit: activeBorder.radiusUnit } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { border: { ...globalStyle.border, radius } },
                        });
                      }
                    }}
                  />
                  <NumericInput
                    style={{ width: 78, flexShrink: 0 }}
                    value={activeBorder.radius.topLeft}
                    min={0}
                    max={activeBorder.radiusUnit === 'pct' ? 50 : 300}
                    step={activeBorder.radiusUnit === 'pct' ? 0.5 : 1}
                    allowFloat={activeBorder.radiusUnit === 'pct'}
                    ariaLabel="Valore border radius"
                    onCommit={(val) => {
                      const radius = createUniformRadius(val);
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { border: { radius, radiusUnit: activeBorder.radiusUnit } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { border: { ...globalStyle.border, radius } },
                        });
                      }
                    }}
                  />
                </div>
              </div>

              <div className="row-2">
                <label className="field">
                  <span className="field-label">Ombra</span>
                  <select
                    className="select"
                    value={activeShadow}
                    onChange={(e) => {
                      const shadow = e.target.value as ShadowPreset;
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { shadow },
                        });
                      } else {
                        dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { shadow } });
                      }
                    }}
                  >
                    <option value="none">Nessuna</option>
                    <option value="soft">Morbida</option>
                    <option value="medium">Media</option>
                    <option value="dramatic">Marcata</option>
                    <option value="float">Fluttuante</option>
                    <option value="sharp">Netta (offset)</option>
                    <option value="glow">Alone diffuso</option>
                    <option value="inset">Interna</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">
                    <span>Opacità</span>
                    <span>{Math.round(activeOpacity * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={activeOpacity}
                    onChange={(e) => {
                      const opacity = Number(e.target.value);
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { opacity },
                        });
                      } else {
                        dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { opacity } });
                      }
                    }}
                  />
                </label>
              </div>
            </section>

            <section className="section">
              <h3 className="section-title">Inquadratura immagine</h3>
              <div className="row-2">
                <label className="field">
                  <span className="field-label">Object-fit</span>
                  <select
                    className="select"
                    value={activeFit}
                    onChange={(e) => {
                      const objectFit = e.target.value as ObjectFitMode;
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { objectFit },
                        });
                      } else {
                        dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { objectFit } });
                      }
                    }}
                  >
                    <option value="cover">Cover (riempi)</option>
                    <option value="contain">Contain (intera)</option>
                    <option value="fill">Fill (adatta)</option>
                  </select>
                </label>

                <div className="field">
                  <span className="field-label">Posizione</span>
                  <div className="pos-grid" role="group" aria-label="Posizione immagine">
                    {POSITIONS.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        className={`pos-cell ${activePos === pos ? 'active' : ''}`}
                        title={pos}
                        onClick={() => {
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { objectPosition: pos },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { objectPosition: pos },
                            });
                          }
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {effectiveScope === 'slot' && selectedSlot && resolvedSelected && (
                <div className="row-2">
                  <label className="field">
                    <span className="field-label">
                      <span>Zoom</span>
                      <span>{resolvedSelected.zoom.toFixed(2)}×</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={2.4}
                      step={0.05}
                      value={resolvedSelected.zoom}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { zoom: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">
                      <span>Rotazione</span>
                      <span>{resolvedSelected.rotation}°</span>
                    </span>
                    <input
                      type="range"
                      min={-15}
                      max={15}
                      step={0.5}
                      value={resolvedSelected.rotation}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { rotation: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              )}
            </section>

            <section className="section">
              <h3 className="section-title">Etichetta / didascalia</h3>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={activeCaption.enabled}
                  onChange={(e) => {
                    const patch: Partial<CaptionStyle> = { enabled: e.target.checked };
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { caption: patch },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { caption: { ...globalStyle.caption, ...patch } },
                      });
                    }
                  }}
                />
                <span>Mostra didascalia copertina</span>
              </label>

              {activeCaption.enabled && (
                <>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={activeCaption.showYear}
                      onChange={(e) => {
                        const patch: Partial<CaptionStyle> = { showYear: e.target.checked };
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { caption: patch },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { caption: { ...globalStyle.caption, ...patch } },
                          });
                        }
                      }}
                    />
                    <span>Aggiungi anno di uscita</span>
                  </label>

                  {effectiveScope === 'slot' && selectedSlot && (
                    <label className="field">
                      <span className="field-label">Testo personalizzato slot</span>
                      <input
                        className="input"
                        placeholder="Lascia vuoto per usare il titolo film"
                        value={selectedSlot.styleOverride.captionText ?? ''}
                        onChange={(e) =>
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { captionText: e.target.value },
                          })
                        }
                      />
                    </label>
                  )}

                  <div className="field">
                    <span className="field-label">Collocazione nello slot</span>
                    <div className="scope-bar" role="group" aria-label="Collocazione didascalia">
                      <button
                        type="button"
                        className={`scope-btn ${activeCaption.placement === 'inside' ? 'active' : ''}`}
                        onClick={() => {
                          const patch: Partial<CaptionStyle> = { placement: 'inside' };
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: patch },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, ...patch } },
                            });
                          }
                        }}
                      >
                        Interno (sopra poster)
                      </button>
                      <button
                        type="button"
                        className={`scope-btn ${activeCaption.placement === 'outside' ? 'active' : ''}`}
                        onClick={() => {
                          const patch: Partial<CaptionStyle> = { placement: 'outside' };
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: patch },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, ...patch } },
                            });
                          }
                        }}
                      >
                        Esterno (fuori slot)
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">Posizione verticale</span>
                    <div className="scope-bar" role="group" aria-label="Posizione verticale didascalia">
                      <button
                        type="button"
                        className={`scope-btn ${activeCaption.edge === 'bottom' ? 'active' : ''}`}
                        onClick={() => {
                          const patch: Partial<CaptionStyle> = { edge: 'bottom' };
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: patch },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, ...patch } },
                            });
                          }
                        }}
                      >
                        In basso
                      </button>
                      <button
                        type="button"
                        className={`scope-btn ${activeCaption.edge === 'top' ? 'active' : ''}`}
                        onClick={() => {
                          const patch: Partial<CaptionStyle> = { edge: 'top' };
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: patch },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, ...patch } },
                            });
                          }
                        }}
                      >
                        In alto
                      </button>
                    </div>
                  </div>

                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">Font</span>
                      <select
                        className="select"
                        aria-label="Font didascalia"
                        value={activeCaption.fontFamily}
                        onChange={(e) => {
                          const fontFamily = e.target.value as CaptionFontFamily;
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: { fontFamily } },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, fontFamily } },
                            });
                          }
                        }}
                      >
                        {GOOGLE_FONT_GROUPS.map((group) => (
                          <optgroup key={group.category} label={group.label}>
                            {group.fonts.map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      <span className="field-label">Peso</span>
                      <select
                        className="select"
                        aria-label="Peso font didascalia"
                        value={activeCaption.fontWeight}
                        onChange={(e) => {
                          const fontWeight = e.target.value as CaptionFontWeight;
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: { fontWeight } },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, fontWeight } },
                            });
                          }
                        }}
                      >
                        <option value="normal">Regolare</option>
                        <option value="semibold">Semibold</option>
                        <option value="bold">Grassetto</option>
                      </select>
                    </label>
                  </div>

                  <FontPreviewChip
                    fontId={activeCaption.fontFamily}
                    weight={activeCaption.fontWeight}
                    italic={activeCaption.italic}
                    uppercase={activeCaption.uppercase}
                    sample="Il Padrino · 1972"
                  />

                  <div className="row-2">
                    <NumericField
                      label="Dimensione"
                      value={activeCaption.fontSize}
                      min={activeCaption.fontSizeUnit === 'pct' ? 1 : 8}
                      max={activeCaption.fontSizeUnit === 'pct' ? 25 : 160}
                      step={activeCaption.fontSizeUnit === 'pct' ? 0.2 : 1}
                      allowFloat={activeCaption.fontSizeUnit === 'pct'}
                      unit={activeCaption.fontSizeUnit}
                      unitAriaLabel="Unità dimensione font didascalia"
                      ariaLabel="Dimensione font didascalia"
                      onUnitChange={(nextUnit) => {
                        const minVal = nextUnit === 'pct' ? 1 : 8;
                        const maxVal = nextUnit === 'pct' ? 25 : 160;
                        const converted = Math.min(
                          maxVal,
                          Math.max(
                            minVal,
                            convertUnitValue(
                              activeCaption.fontSize,
                              activeCaption.fontSizeUnit,
                              nextUnit,
                              metrics.slotHeight,
                            ),
                          ),
                        );
                        const patch: Partial<CaptionStyle> = {
                          fontSize: converted,
                          fontSizeUnit: nextUnit,
                        };
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { caption: patch },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { caption: { ...globalStyle.caption, ...patch } },
                          });
                        }
                      }}
                      onCommit={(fontSize) => {
                        const patch: Partial<CaptionStyle> = {
                          fontSize,
                          fontSizeUnit: activeCaption.fontSizeUnit,
                        };
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { caption: patch },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { caption: { ...globalStyle.caption, ...patch } },
                          });
                        }
                      }}
                    />

                    <NumericField
                      label="Padding Y"
                      value={activeCaption.paddingY}
                      min={0}
                      max={activeCaption.paddingYUnit === 'pct' ? 20 : 120}
                      step={activeCaption.paddingYUnit === 'pct' ? 0.5 : 1}
                      allowFloat={activeCaption.paddingYUnit === 'pct'}
                      unit={activeCaption.paddingYUnit}
                      unitAriaLabel="Unità spaziatura verticale didascalia"
                      ariaLabel="Spaziatura verticale didascalia"
                      onUnitChange={(nextUnit) => {
                        const maxVal = nextUnit === 'pct' ? 20 : 120;
                        const converted = Math.min(
                          maxVal,
                          convertUnitValue(
                            activeCaption.paddingY,
                            activeCaption.paddingYUnit,
                            nextUnit,
                            metrics.slotHeight,
                          ),
                        );
                        const patch: Partial<CaptionStyle> = {
                          paddingY: converted,
                          paddingYUnit: nextUnit,
                        };
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { caption: patch },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { caption: { ...globalStyle.caption, ...patch } },
                          });
                        }
                      }}
                      onCommit={(paddingY) => {
                        const patch: Partial<CaptionStyle> = {
                          paddingY,
                          paddingYUnit: activeCaption.paddingYUnit,
                        };
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { caption: patch },
                          });
                        } else {
                          dispatch({
                            type: 'UPDATE_GLOBAL_STYLE',
                            patch: { caption: { ...globalStyle.caption, ...patch } },
                          });
                        }
                      }}
                    />
                  </div>

                  <div className="field">
                    <span className="field-label">Allineamento e stile</span>
                    <div className="caption-toolbar" role="group" aria-label="Formattazione didascalia">
                      <div className="caption-btn-group">
                        {(['left', 'center', 'right'] as const).map((al) => {
                          const Icon =
                            al === 'left' ? AlignLeft : al === 'right' ? AlignRight : AlignCenter;
                          const label =
                            al === 'left'
                              ? 'Allinea a sinistra'
                              : al === 'right'
                                ? 'Allinea a destra'
                                : 'Allinea al centro';
                          return (
                            <button
                              key={al}
                              type="button"
                              className={`fmt-btn ${activeCaption.align === al ? 'active' : ''}`}
                              aria-label={label}
                              aria-pressed={activeCaption.align === al}
                              title={label}
                              onClick={() => {
                                if (effectiveScope === 'slot' && selectedSlot) {
                                  dispatch({
                                    type: 'UPDATE_SLOT_OVERRIDE',
                                    slotId: selectedSlot.slotId,
                                    patch: { caption: { align: al } },
                                  });
                                } else {
                                  dispatch({
                                    type: 'UPDATE_GLOBAL_STYLE',
                                    patch: { caption: { ...globalStyle.caption, align: al } },
                                  });
                                }
                              }}
                            >
                              <Icon size={14} />
                            </button>
                          );
                        })}
                      </div>

                      <div className="caption-btn-group">
                        <button
                          type="button"
                          className={`fmt-btn ${activeCaption.italic ? 'active' : ''}`}
                          aria-label="Corsivo"
                          aria-pressed={activeCaption.italic}
                          title="Corsivo"
                          onClick={() => {
                            const italic = !activeCaption.italic;
                            if (effectiveScope === 'slot' && selectedSlot) {
                              dispatch({
                                type: 'UPDATE_SLOT_OVERRIDE',
                                slotId: selectedSlot.slotId,
                                patch: { caption: { italic } },
                              });
                            } else {
                              dispatch({
                                type: 'UPDATE_GLOBAL_STYLE',
                                patch: { caption: { ...globalStyle.caption, italic } },
                              });
                            }
                          }}
                        >
                          <Italic size={14} />
                        </button>
                        <button
                          type="button"
                          className={`fmt-btn ${activeCaption.uppercase ? 'active' : ''}`}
                          aria-label="Tutto maiuscolo"
                          aria-pressed={activeCaption.uppercase}
                          title="Tutto maiuscolo"
                          onClick={() => {
                            const uppercase = !activeCaption.uppercase;
                            if (effectiveScope === 'slot' && selectedSlot) {
                              dispatch({
                                type: 'UPDATE_SLOT_OVERRIDE',
                                slotId: selectedSlot.slotId,
                                patch: { caption: { uppercase } },
                              });
                            } else {
                              dispatch({
                                type: 'UPDATE_GLOBAL_STYLE',
                                patch: { caption: { ...globalStyle.caption, uppercase } },
                              });
                            }
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em' }}>
                            AA
                          </span>
                        </button>
                      </div>

                      <div className="caption-btn-group">
                        {([1, 2] as const).map((lines) => (
                          <button
                            key={lines}
                            type="button"
                            className={`fmt-btn ${activeCaption.maxLines === lines ? 'active' : ''}`}
                            aria-label={`Massimo ${lines} ${lines === 1 ? 'riga' : 'righe'}`}
                            aria-pressed={activeCaption.maxLines === lines}
                            title={`Massimo ${lines} ${lines === 1 ? 'riga' : 'righe'}`}
                            onClick={() => {
                              if (effectiveScope === 'slot' && selectedSlot) {
                                dispatch({
                                  type: 'UPDATE_SLOT_OVERRIDE',
                                  slotId: selectedSlot.slotId,
                                  patch: { caption: { maxLines: lines } },
                                });
                              } else {
                                dispatch({
                                  type: 'UPDATE_GLOBAL_STYLE',
                                  patch: { caption: { ...globalStyle.caption, maxLines: lines } },
                                });
                              }
                            }}
                          >
                            <span style={{ fontSize: 11, fontWeight: 600 }}>{lines}R</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">
                      <span>Colore testo</span>
                      <label className="check-inline">
                        <input
                          type="checkbox"
                          checked={activeCaption.textShadow}
                          onChange={(e) => {
                            const textShadow = e.target.checked;
                            if (effectiveScope === 'slot' && selectedSlot) {
                              dispatch({
                                type: 'UPDATE_SLOT_OVERRIDE',
                                slotId: selectedSlot.slotId,
                                patch: { caption: { textShadow } },
                              });
                            } else {
                              dispatch({
                                type: 'UPDATE_GLOBAL_STYLE',
                                patch: { caption: { ...globalStyle.caption, textShadow } },
                              });
                            }
                          }}
                        />
                        <span>Ombra</span>
                      </label>
                    </span>
                    <div className="color-input-wrap">
                      <input
                        className="color-swatch"
                        type="color"
                        aria-label="Colore testo didascalia"
                        value={activeCaption.color}
                        onChange={(e) => {
                          const color = e.target.value;
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: { color } },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, color } },
                            });
                          }
                        }}
                      />
                      <input
                        className="input"
                        value={activeCaption.color}
                        onChange={(e) => {
                          const color = e.target.value;
                          if (effectiveScope === 'slot' && selectedSlot) {
                            dispatch({
                              type: 'UPDATE_SLOT_OVERRIDE',
                              slotId: selectedSlot.slotId,
                              patch: { caption: { color } },
                            });
                          } else {
                            dispatch({
                              type: 'UPDATE_GLOBAL_STYLE',
                              patch: { caption: { ...globalStyle.caption, color } },
                            });
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">Sfondo didascalia</span>
                    <div className="scope-bar cols-3" role="group" aria-label="Stile sfondo didascalia">
                      {(
                        [
                          { id: 'gradient', label: 'Sfumatura' },
                          { id: 'solid', label: 'Fascia' },
                          { id: 'none', label: 'Nessuno' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`scope-btn ${activeCaption.bgMode === opt.id ? 'active' : ''}`}
                          onClick={() => {
                            if (effectiveScope === 'slot' && selectedSlot) {
                              dispatch({
                                type: 'UPDATE_SLOT_OVERRIDE',
                                slotId: selectedSlot.slotId,
                                patch: { caption: { bgMode: opt.id } },
                              });
                            } else {
                              dispatch({
                                type: 'UPDATE_GLOBAL_STYLE',
                                patch: { caption: { ...globalStyle.caption, bgMode: opt.id } },
                              });
                            }
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeCaption.bgMode !== 'none' && (
                    <div className="row-2" style={{ alignItems: 'end' }}>
                      <div className="field">
                        <span className="field-label">Colore sfondo</span>
                        <div className="color-input-wrap">
                          <input
                            className="color-swatch"
                            type="color"
                            aria-label="Colore sfondo didascalia"
                            value={activeCaption.bgColor}
                            onChange={(e) => {
                              const bgColor = e.target.value;
                              if (effectiveScope === 'slot' && selectedSlot) {
                                dispatch({
                                  type: 'UPDATE_SLOT_OVERRIDE',
                                  slotId: selectedSlot.slotId,
                                  patch: { caption: { bgColor } },
                                });
                              } else {
                                dispatch({
                                  type: 'UPDATE_GLOBAL_STYLE',
                                  patch: { caption: { ...globalStyle.caption, bgColor } },
                                });
                              }
                            }}
                          />
                          <input
                            className="input"
                            value={activeCaption.bgColor}
                            onChange={(e) => {
                              const bgColor = e.target.value;
                              if (effectiveScope === 'slot' && selectedSlot) {
                                dispatch({
                                  type: 'UPDATE_SLOT_OVERRIDE',
                                  slotId: selectedSlot.slotId,
                                  patch: { caption: { bgColor } },
                                });
                              } else {
                                dispatch({
                                  type: 'UPDATE_GLOBAL_STYLE',
                                  patch: { caption: { ...globalStyle.caption, bgColor } },
                                });
                              }
                            }}
                          />
                        </div>
                      </div>

                      <label className="field">
                        <span className="field-label">
                          <span>Opacità</span>
                          <span>{Math.round(activeCaption.bgOpacity * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          aria-label="Opacità sfondo didascalia"
                          value={activeCaption.bgOpacity}
                          onChange={(e) => {
                            const bgOpacity = Number(e.target.value);
                            if (effectiveScope === 'slot' && selectedSlot) {
                              dispatch({
                                type: 'UPDATE_SLOT_OVERRIDE',
                                slotId: selectedSlot.slotId,
                                patch: { caption: { bgOpacity } },
                              });
                            } else {
                              dispatch({
                                type: 'UPDATE_GLOBAL_STYLE',
                                patch: { caption: { ...globalStyle.caption, bgOpacity } },
                              });
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="section">
              <h3 className="section-title">Anno di uscita</h3>
              <div className="scope-bar" role="group" aria-label="Modalità anno di uscita">
                <button
                  type="button"
                  className={`scope-btn ${yearMode === 'hidden' ? 'active' : ''}`}
                  onClick={() => {
                    updateCaptionPatch({ showYear: false });
                    updateYearBadge({ enabled: false });
                  }}
                >
                  Nascosto
                </button>
                <button
                  type="button"
                  className={`scope-btn ${yearMode === 'inline' ? 'active' : ''}`}
                  onClick={() => {
                    updateCaptionPatch({ showYear: true });
                    updateYearBadge({ enabled: false });
                  }}
                >
                  Nel titolo
                </button>
                <button
                  type="button"
                  className={`scope-btn ${yearMode === 'badge' ? 'active' : ''}`}
                  onClick={() => {
                    updateCaptionPatch({ showYear: false });
                    updateYearBadge({ enabled: true });
                  }}
                >
                  Badge
                </button>
              </div>

              {yearMode === 'inline' && !activeCaption.enabled && (
                <div className="stat-sub">
                  Attiva &quot;Mostra didascalia copertina&quot; qui sopra per vedere l&apos;anno
                  nel titolo.
                </div>
              )}

              {yearMode === 'badge' && (
                <>
                  <div className="field">
                    <span className="field-label">Formato</span>
                    <div className="filter-chips" role="group" aria-label="Formato anno badge">
                      {(
                        [
                          ['YYYY', 'AAAA'],
                          ['YY_SPLIT', 'AA / AA'],
                          ['YY', 'AA'],
                        ] as Array<[YearBadgeFormat, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          className={`chip-btn ${activeYearBadge.format === val ? 'active' : ''}`}
                          onClick={() => updateYearBadge({ format: val })}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`chip-btn ${activeYearBadge.rotation === 90 ? 'active' : ''}`}
                        aria-pressed={activeYearBadge.rotation === 90}
                        onClick={() =>
                          updateYearBadge({ rotation: activeYearBadge.rotation === 90 ? 0 : 90 })
                        }
                      >
                        90°
                      </button>
                    </div>
                  </div>

                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={activeYearBadge.parentheses}
                      onChange={(e) => updateYearBadge({ parentheses: e.target.checked })}
                    />
                    <span>Mostra parentesi (es. (1995))</span>
                  </label>

                  <div className="field">
                    <span className="field-label">Posizione nello slot</span>
                    <div className="pos-grid" role="group" aria-label="Posizione badge anno">
                      {(
                        [
                          ['top-left', '↖'],
                          ['top-center', '↑'],
                          ['top-right', '↗'],
                          ['center-left', '←'],
                          ['center', '•'],
                          ['center-right', '→'],
                          ['bottom-left', '↙'],
                          ['bottom-center', '↓'],
                          ['bottom-right', '↘'],
                        ] as Array<[YearBadgePosition, string]>
                      ).map(([pos, glyph]) => (
                        <button
                          key={pos}
                          type="button"
                          className={`pos-btn ${activeYearBadge.position === pos ? 'active' : ''}`}
                          aria-label={`Posizione badge ${pos}`}
                          onClick={() => updateYearBadge({ position: pos })}
                        >
                          {glyph}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={`chip-btn ${activeYearBadge.position === 'full-slot' ? 'active' : ''}`}
                      style={{ width: '100%', marginTop: 4 }}
                      onClick={() => updateYearBadge({ position: 'full-slot' })}
                    >
                      Overlay full slot
                    </button>
                  </div>

                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">Font badge</span>
                      <select
                        className="select"
                        aria-label="Font badge anno"
                        value={activeYearBadge.fontFamily}
                        onChange={(e) =>
                          updateYearBadge({ fontFamily: e.target.value as CaptionFontFamily })
                        }
                      >
                        {GOOGLE_FONT_GROUPS.map((group) => (
                          <optgroup key={group.category} label={group.label}>
                            {group.fonts.map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span className="field-label">Peso</span>
                      <select
                        className="select"
                        aria-label="Peso font badge anno"
                        value={activeYearBadge.fontWeight}
                        onChange={(e) =>
                          updateYearBadge({ fontWeight: e.target.value as CaptionFontWeight })
                        }
                      >
                        <option value="normal">Regolare</option>
                        <option value="semibold">Semibold</option>
                        <option value="bold">Grassetto</option>
                      </select>
                    </label>
                  </div>

                  <FontPreviewChip
                    fontId={activeYearBadge.fontFamily}
                    weight={activeYearBadge.fontWeight}
                    italic={activeYearBadge.italic}
                    sample={
                      activeYearBadge.format === 'YY'
                        ? activeYearBadge.parentheses
                          ? '(95)'
                          : '95'
                        : activeYearBadge.parentheses
                          ? '(1995)'
                          : '1995'
                    }
                  />

                  <div className="row-2">
                    <NumericField
                      label="Dimensione"
                      value={activeYearBadge.fontSize}
                      min={activeYearBadge.fontSizeUnit === 'pct' ? 1 : 8}
                      max={activeYearBadge.fontSizeUnit === 'pct' ? 60 : 320}
                      step={activeYearBadge.fontSizeUnit === 'pct' ? 0.5 : 1}
                      allowFloat={activeYearBadge.fontSizeUnit === 'pct'}
                      unitSuffix={activeYearBadge.fontSizeUnit === 'pct' ? '%' : 'px'}
                      ariaLabel="Dimensione font badge anno"
                      onCommit={(fontSize) => updateYearBadge({ fontSize })}
                    />
                    <NumericField
                      label="Tracking"
                      value={activeYearBadge.letterSpacing}
                      min={-0.1}
                      max={0.6}
                      step={0.02}
                      allowFloat
                      unitSuffix="em"
                      ariaLabel="Tracking badge anno"
                      onCommit={(letterSpacing) => updateYearBadge({ letterSpacing })}
                    />
                  </div>

                  <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                    <span className="field-label" style={{ margin: 0 }}>Unità dimensione</span>
                    <UnitSwitch
                      unit={activeYearBadge.fontSizeUnit}
                      ariaLabel="Unità dimensione badge anno"
                      onChange={(nextUnit) =>
                        updateYearBadge({
                          fontSizeUnit: nextUnit,
                          fontSize: convertUnitValue(
                            activeYearBadge.fontSize,
                            activeYearBadge.fontSizeUnit,
                            nextUnit,
                            metrics.slotHeight,
                          ),
                        })
                      }
                    />
                  </div>

                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">Colore testo</span>
                      <div className="color-input-wrap">
                        <input
                          className="color-swatch"
                          type="color"
                          value={activeYearBadge.color}
                          onChange={(e) => updateYearBadge({ color: e.target.value })}
                        />
                        <input
                          className="input"
                          value={activeYearBadge.color}
                          onChange={(e) => updateYearBadge({ color: e.target.value })}
                        />
                      </div>
                    </label>
                    <label className="field">
                      <span className="field-label">
                        <span>Opacità testo</span>
                        <span>{Math.round(activeYearBadge.textOpacity * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        aria-label="Opacità testo badge anno"
                        value={activeYearBadge.textOpacity}
                        onChange={(e) => updateYearBadge({ textOpacity: Number(e.target.value) })}
                      />
                    </label>
                  </div>

                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">Colore sfondo</span>
                      <div className="color-input-wrap">
                        <input
                          className="color-swatch"
                          type="color"
                          value={activeYearBadge.bgColor}
                          onChange={(e) => updateYearBadge({ bgColor: e.target.value })}
                        />
                        <input
                          className="input"
                          value={activeYearBadge.bgColor}
                          onChange={(e) => updateYearBadge({ bgColor: e.target.value })}
                        />
                      </div>
                    </label>
                    <label className="field">
                      <span className="field-label">
                        <span>Opacità sfondo</span>
                        <span>{Math.round(activeYearBadge.bgOpacity * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        aria-label="Opacità sfondo badge anno"
                        value={activeYearBadge.bgOpacity}
                        onChange={(e) => updateYearBadge({ bgOpacity: Number(e.target.value) })}
                      />
                    </label>
                  </div>

                  {activeYearBadge.position !== 'full-slot' && (
                    <>
                      <div className="row-2">
                        <NumericField
                          label="Padding X"
                          value={activeYearBadge.paddingX}
                          min={0}
                          max={activeYearBadge.paddingUnit === 'pct' ? 30 : 200}
                          step={activeYearBadge.paddingUnit === 'pct' ? 0.2 : 1}
                          allowFloat={activeYearBadge.paddingUnit === 'pct'}
                          unitSuffix={activeYearBadge.paddingUnit === 'pct' ? '%' : 'px'}
                          ariaLabel="Padding orizzontale badge anno"
                          onCommit={(paddingX) => updateYearBadge({ paddingX })}
                        />
                        <NumericField
                          label="Padding Y"
                          value={activeYearBadge.paddingY}
                          min={0}
                          max={activeYearBadge.paddingUnit === 'pct' ? 30 : 200}
                          step={activeYearBadge.paddingUnit === 'pct' ? 0.2 : 1}
                          allowFloat={activeYearBadge.paddingUnit === 'pct'}
                          unitSuffix={activeYearBadge.paddingUnit === 'pct' ? '%' : 'px'}
                          ariaLabel="Padding verticale badge anno"
                          onCommit={(paddingY) => updateYearBadge({ paddingY })}
                        />
                      </div>
                      <div className="row-2">
                        <NumericField
                          label="Offset X"
                          value={activeYearBadge.offsetX}
                          min={-20}
                          max={activeYearBadge.offsetUnit === 'pct' ? 50 : 400}
                          step={activeYearBadge.offsetUnit === 'pct' ? 0.5 : 1}
                          allowFloat={activeYearBadge.offsetUnit === 'pct'}
                          unitSuffix={activeYearBadge.offsetUnit === 'pct' ? '%' : 'px'}
                          ariaLabel="Offset X badge anno"
                          onCommit={(offsetX) => updateYearBadge({ offsetX })}
                        />
                        <NumericField
                          label="Offset Y"
                          value={activeYearBadge.offsetY}
                          min={-20}
                          max={activeYearBadge.offsetUnit === 'pct' ? 50 : 400}
                          step={activeYearBadge.offsetUnit === 'pct' ? 0.5 : 1}
                          allowFloat={activeYearBadge.offsetUnit === 'pct'}
                          unitSuffix={activeYearBadge.offsetUnit === 'pct' ? '%' : 'px'}
                          ariaLabel="Offset Y badge anno"
                          onCommit={(offsetY) => updateYearBadge({ offsetY })}
                        />
                      </div>
                      <NumericField
                        label="Raggio angoli"
                        value={activeYearBadge.borderRadius}
                        min={0}
                        max={activeYearBadge.borderRadiusUnit === 'pct' ? 50 : 200}
                        step={activeYearBadge.borderRadiusUnit === 'pct' ? 0.2 : 1}
                        allowFloat={activeYearBadge.borderRadiusUnit === 'pct'}
                        unitSuffix={activeYearBadge.borderRadiusUnit === 'pct' ? '%' : 'px'}
                        ariaLabel="Raggio angoli badge anno"
                        onCommit={(borderRadius) => updateYearBadge({ borderRadius })}
                      />
                    </>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
