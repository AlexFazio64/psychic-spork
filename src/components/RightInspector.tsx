import { useEffect, useState } from 'react';
import { Code2, Grid3X3, Image as ImageIcon, Paintbrush, RotateCcw } from 'lucide-react';
import { CANVAS_PRESETS } from '../domain/layout.ts';
import { hasStyleOverride, resolveSlotStyle } from '../domain/styles.ts';
import {
  createUniformRadius,
  createUniformSpacing,
  type BackgroundStyle,
  type BorderLineStyle,
  type ObjectFitMode,
  type ShadowPreset,
  type SizingMode,
} from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';

export type InspectorTab = 'grid' | 'style' | 'css';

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

const SELECTOR_CHIPS = [
  '.collage-root',
  '.collage-grid',
  '.collage-slot',
  '.collage-img',
  '.collage-caption',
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
    ? resolveSlotStyle(globalStyle, selectedSlot.styleOverride)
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
        <button
          role="tab"
          aria-selected={tab === 'css'}
          className={`panel-tab ${tab === 'css' ? 'active' : ''}`}
          onClick={() => setTab('css')}
        >
          <Code2 size={13} />
          <span>CSS</span>
        </button>
      </div>

      <div className="panel-body scroller">
        {tab === 'grid' && (
          <>
            <section className="section">
              <h3 className="section-title">Modalità dimensionamento</h3>
              <div className="field">
                <select
                  className="select"
                  aria-label="Modalità dimensionamento griglia"
                  value={grid.sizingMode}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_GRID',
                      patch: { sizingMode: e.target.value as SizingMode },
                    })
                  }
                >
                  <option value="auto-fit">Auto-fit (calcolo ottimale righe × colonne)</option>
                  <option value="fixed-canvas">Canvas fisso (pixel totali)</option>
                  <option value="fixed-slot">Slot fisso (pixel per singola cella)</option>
                </select>
              </div>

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
                        targetAspectRatio: preset.ratio,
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
                    non saranno visibili finché non aumenti righe/colonne o attivi Auto-fit.
                  </span>
                </div>
              )}
              {metrics.emptySlots > 0 && state.project.items.length > 0 && (
                <div className="stat-sub">
                  Celle libere nella griglia: {metrics.emptySlots}
                </div>
              )}
            </section>

            <section className="section">
              <h3 className="section-title">Dimensioni</h3>

              {grid.sizingMode === 'auto-fit' && (
                <div className="row-2">
                  <label className="field">
                    <span className="field-label">Ratio target griglia</span>
                    <input
                      className="input"
                      value={grid.targetAspectRatio}
                      placeholder="16:9"
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { targetAspectRatio: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Ratio singolo slot</span>
                    <input
                      className="input"
                      value={grid.slotAspectRatio}
                      placeholder="2:3"
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { slotAspectRatio: e.target.value },
                        })
                      }
                    />
                  </label>
                </div>
              )}

              {grid.sizingMode !== 'auto-fit' && (
                <div className="row-2">
                  <label className="field">
                    <span className="field-label">Colonne</span>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={40}
                      value={grid.columns}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { columns: Math.max(1, Number(e.target.value) || 1) },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Righe</span>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={40}
                      value={grid.rows}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { rows: Math.max(1, Number(e.target.value) || 1) },
                        })
                      }
                    />
                  </label>
                </div>
              )}

              {grid.sizingMode !== 'fixed-slot' && (
                <div className="row-2">
                  <label className="field">
                    <span className="field-label">Canvas L (px)</span>
                    <input
                      className="input"
                      type="number"
                      min={100}
                      max={16384}
                      value={grid.canvasWidth}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { canvasWidth: Number(e.target.value) || 100 },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Canvas H (px)</span>
                    <input
                      className="input"
                      type="number"
                      min={100}
                      max={16384}
                      value={grid.canvasHeight}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GRID',
                          patch: { canvasHeight: Number(e.target.value) || 100 },
                        })
                      }
                    />
                  </label>
                </div>
              )}

              {grid.sizingMode === 'fixed-slot' && (
                <>
                  <div className="row-2">
                    <label className="field">
                      <span className="field-label">Slot L (px)</span>
                      <input
                        className="input"
                        type="number"
                        min={40}
                        max={8192}
                        value={grid.slotWidth}
                        onChange={(e) =>
                          dispatch({
                            type: 'UPDATE_GRID',
                            patch: { slotWidth: Number(e.target.value) || 40 },
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Slot H (px)</span>
                      <input
                        className="input"
                        type="number"
                        min={40}
                        max={8192}
                        value={grid.slotHeight}
                        onChange={(e) =>
                          dispatch({
                            type: 'UPDATE_GRID',
                            patch: {
                              slotHeight: Number(e.target.value) || 40,
                              slotAspectRatio: 'auto',
                            },
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="field">
                    <span className="field-label">Aspect ratio slot rapido</span>
                    <div className="filter-chips">
                      {['2:3', '4:5', '1:1', '16:9', 'auto'].map((r) => (
                        <button
                          key={r}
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
              <h3 className="section-title">Spaziatura e sfondo canvas</h3>
              <div className="row-2">
                <label className="field">
                  <span className="field-label">Gap orizzontale (px)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={500}
                    value={globalStyle.gapX}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { gapX: Math.max(0, Number(e.target.value) || 0) },
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">Gap verticale (px)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={500}
                    value={globalStyle.gapY}
                    onChange={(e) =>
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { gapY: Math.max(0, Number(e.target.value) || 0) },
                      })
                    }
                  />
                </label>
              </div>

              <label className="field">
                <span className="field-label">
                  <span>Margine esterno (px)</span>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ height: 18, padding: '0 4px', fontSize: 10.5 }}
                    onClick={() =>
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { outerPadding: createUniformSpacing(globalStyle.outerPadding.top) },
                      })
                    }
                  >
                    Uniforma
                  </button>
                </span>
                <div className="row-4">
                  {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                    <input
                      key={side}
                      className="input"
                      type="number"
                      min={0}
                      max={1000}
                      title={side}
                      aria-label={`Padding canvas ${side}`}
                      value={globalStyle.outerPadding[side]}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: {
                            outerPadding: {
                              ...globalStyle.outerPadding,
                              [side]: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                        })
                      }
                    />
                  ))}
                </div>
              </label>

              <div className="field">
                <span className="field-label">Sfondo collage</span>
                <select
                  className="select"
                  value={globalStyle.background.type}
                  onChange={(e) =>
                    updateBackground('canvas', {
                      type: e.target.value as BackgroundStyle['type'],
                    })
                  }
                >
                  <option value="solid">Tinta unita</option>
                  <option value="transparent">Trasparente (PNG alfa)</option>
                  <option value="linear-gradient">Gradiente lineare</option>
                  <option value="radial-gradient">Gradiente radiale</option>
                </select>
              </div>

              {globalStyle.background.type === 'solid' && (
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
                value={activeSlotBg.type}
                onChange={(e) =>
                  updateBackground('slot', { type: e.target.value as BackgroundStyle['type'] })
                }
              >
                <option value="solid">Tinta unita</option>
                <option value="transparent">Trasparente</option>
                <option value="linear-gradient">Gradiente lineare</option>
                <option value="radial-gradient">Gradiente radiale</option>
              </select>

              {activeSlotBg.type === 'solid' && (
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

              <label className="field">
                <span className="field-label">Padding interno T / R / B / L (px)</span>
                <div className="row-4">
                  {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                    <input
                      key={side}
                      className="input"
                      type="number"
                      min={0}
                      max={400}
                      value={activeSlotPad[side]}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        if (effectiveScope === 'slot' && selectedSlot) {
                          dispatch({
                            type: 'UPDATE_SLOT_OVERRIDE',
                            slotId: selectedSlot.slotId,
                            patch: { slotPadding: { [side]: val } },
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
              </label>
            </section>

            <section className="section">
              <h3 className="section-title">Bordi, angoli e ombra</h3>
              <div className="row-2">
                <label className="field">
                  <span className="field-label">Spessore (px)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={100}
                    value={activeBorder.width}
                    onChange={(e) => {
                      const width = Math.max(0, Number(e.target.value) || 0);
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
                </label>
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
                  <span>Border radius (px)</span>
                  <span>{activeBorder.radius.topLeft}px</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={activeBorder.radius.topLeft}
                  onChange={(e) => {
                    const radius = createUniformRadius(Number(e.target.value));
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { border: { radius } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { border: { ...globalStyle.border, radius } },
                      });
                    }
                  }}
                />
              </label>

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
                    if (effectiveScope === 'slot' && selectedSlot) {
                      dispatch({
                        type: 'UPDATE_SLOT_OVERRIDE',
                        slotId: selectedSlot.slotId,
                        patch: { caption: { enabled: e.target.checked } },
                      });
                    } else {
                      dispatch({
                        type: 'UPDATE_GLOBAL_STYLE',
                        patch: { caption: { ...globalStyle.caption, enabled: e.target.checked } },
                      });
                    }
                  }}
                />
                <span>Mostra titolo sotto/sopra la locandina</span>
              </label>

              {activeCaption.enabled && (
                <div className="row-2">
                  <select
                    className="select"
                    value={activeCaption.position}
                    onChange={(e) => {
                      const position = e.target.value as 'bottom' | 'overlay-bottom' | 'top';
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { caption: { position } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { caption: { ...globalStyle.caption, position } },
                        });
                      }
                    }}
                  >
                    <option value="overlay-bottom">Overlay in basso</option>
                    <option value="bottom">Sotto la locandina</option>
                    <option value="top">In alto</option>
                  </select>
                  <input
                    className="input"
                    type="number"
                    min={10}
                    max={120}
                    value={activeCaption.fontSize}
                    onChange={(e) => {
                      const fontSize = Math.max(10, Number(e.target.value) || 14);
                      if (effectiveScope === 'slot' && selectedSlot) {
                        dispatch({
                          type: 'UPDATE_SLOT_OVERRIDE',
                          slotId: selectedSlot.slotId,
                          patch: { caption: { fontSize } },
                        });
                      } else {
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: { caption: { ...globalStyle.caption, fontSize } },
                        });
                      }
                    }}
                  />
                </div>
              )}

              {effectiveScope === 'slot' && selectedSlot && activeCaption.enabled && (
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
            </section>
          </>
        )}

        {tab === 'css' && (
          <>
            <section className="section">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={globalStyle.customCssEnabled}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_GLOBAL_STYLE',
                      patch: { customCssEnabled: e.target.checked },
                    })
                  }
                />
                <span>Abilita CSS custom (globale e slot)</span>
              </label>

              <div className="field">
                <span className="field-label">Selettori isolati disponibili</span>
                <div className="filter-chips">
                  {SELECTOR_CHIPS.map((sel) => (
                    <button
                      key={sel}
                      type="button"
                      className="selector-chip"
                      onClick={() =>
                        dispatch({
                          type: 'UPDATE_GLOBAL_STYLE',
                          patch: {
                            customCss: `${globalStyle.customCss}${globalStyle.customCss ? '\n' : ''}${sel} {\n  \n}`,
                          },
                        })
                      }
                    >
                      {sel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="notice info" style={{ fontSize: 11.5 }}>
                <span>
                  Tutte le regole sono automaticamente isolate sul container del collage: non possono
                  alterare la UI dell&apos;editor. Alcune proprietà CSS sperimentali potrebbero variare
                  nell&apos;export PNG basato su SVG <code>foreignObject</code>.
                </span>
              </div>
            </section>

            <section className="section">
              <label className="field">
                <span className="field-label">CSS custom globale</span>
                <textarea
                  className="textarea mono"
                  rows={7}
                  placeholder={'.collage-slot {\n  filter: contrast(1.06);\n}'}
                  value={globalStyle.customCss}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_GLOBAL_STYLE',
                      patch: { customCss: e.target.value },
                    })
                  }
                />
              </label>
            </section>

            <section className="section">
              <label className="field">
                <span className="field-label">
                  <span>
                    CSS singolo slot{' '}
                    {selectedSlot
                      ? `(${selectedSlot.tmdb?.title || selectedSlot.rawQuery || 'slot'})`
                      : ''}
                  </span>
                </span>
                <textarea
                  className="textarea mono"
                  rows={5}
                  disabled={!selectedSlot}
                  placeholder={
                    selectedSlot
                      ? 'filter: grayscale(100%);\nbox-shadow: 0 0 0 4px #e0a33b;'
                      : 'Seleziona uno slot nella griglia'
                  }
                  value={selectedSlot?.customCss ?? ''}
                  onChange={(e) => {
                    if (!selectedSlot) return;
                    dispatch({
                      type: 'UPDATE_SLOT_CUSTOM_CSS',
                      slotId: selectedSlot.slotId,
                      css: e.target.value,
                    });
                  }}
                />
              </label>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
