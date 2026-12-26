import {
  DOMINANT_COLOR_ALGORITHMS,
  getDominantColorAlgorithmHint,
} from '../../domain/colorSort.ts';
import type { GridMetrics } from '../../domain/layout.ts';
import { convertUnitValue } from '../../domain/styles.ts';
import {
  createUniformSpacing,
  type BackgroundStyle,
  type BoxSpacing,
  type DominantColorAlgorithm,
  type GlobalStyle,
  type SizeUnit,
  type SlotItem,
} from '../../domain/types.ts';
import type { StudioAction } from '../../state/studioContext.tsx';
import { SpacingFourSidesInput } from './SpacingFourSidesInput.tsx';

interface BackgroundSectionProps {
  effectiveScope: 'global' | 'slot';
  globalStyle: GlobalStyle;
  selectedSlot: SlotItem | null;
  activeSlotBg: BackgroundStyle;
  activeSlotPad: BoxSpacing;
  activeSlotPadUnit: SizeUnit;
  metrics: GridMetrics;
  updateBackground: (target: 'canvas' | 'slot', patch: Partial<BackgroundStyle>) => void;
  dispatch: React.Dispatch<StudioAction>;
}

export function BackgroundSection({
  effectiveScope,
  globalStyle,
  selectedSlot,
  activeSlotBg,
  activeSlotPad,
  activeSlotPadUnit,
  metrics,
  updateBackground,
  dispatch,
}: BackgroundSectionProps) {
  return (
    <section className="inspector-section">
      <h3 className="section-title">Sfondo e spaziatura interna</h3>

      {effectiveScope === 'global' && (
        <div className="field" style={{ gap: 8 }}>
          <label className="field">
            <span className="field-label">Sfondo Grid</span>
            <select
              className="select"
              aria-label="Sfondo Grid"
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
              <option value="solid">Colore pieno</option>
              <option value="ambient-blur">Sfondo cromatico</option>
              <option value="transparent">Trasparente</option>
              <option value="linear-gradient">Sfumatura lineare</option>
              <option value="radial-gradient">Sfumatura radiale</option>
            </select>
          </label>

          {globalStyle.background.type === 'solid' && (
            <div className="color-input-wrap">
              <input
                className="color-swatch"
                type="color"
                aria-label="Colore sfondo Grid"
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

          {globalStyle.background.type === 'ambient-blur' && (
            <div className="field" style={{ gap: 8 }}>
              <label className="field">
                <span className="field-label">Tono colore</span>
                <select
                  className="select"
                  aria-label="Tono colore sfondo cromatico"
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
                  <span>Sfocatura</span>
                  <span className="field-range">{globalStyle.background.ambientBlur ?? 65}%</span>
                </span>
                <input
                  type="range"
                  aria-label="Sfocatura sfondo cromatico"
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
                    <span>Intensità</span>
                    <span className="field-range">
                      {globalStyle.background.ambientSaturation ?? 120}%
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Intensità sfondo cromatico"
                    min={0}
                    max={200}
                    step={5}
                    value={globalStyle.background.ambientSaturation ?? 120}
                    onChange={(e) =>
                      updateBackground('canvas', { ambientSaturation: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">
                    <span>Luminosità</span>
                    <span className="field-range">
                      {globalStyle.background.ambientBrightness ?? 55}%
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Luminosità sfondo cromatico"
                    min={20}
                    max={130}
                    step={5}
                    value={globalStyle.background.ambientBrightness ?? 55}
                    onChange={(e) =>
                      updateBackground('canvas', { ambientBrightness: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <details className="field collapsible-field" style={{ gap: 6 }}>
                <summary className="field-label collapsible-summary">
                  <span>Colore di riserva</span>
                </summary>
                <div className="color-input-wrap" style={{ marginTop: 6 }}>
                  <input
                    className="color-swatch"
                    type="color"
                    aria-label="Colore di riserva sfondo"
                    value={globalStyle.background.color}
                    onChange={(e) => updateBackground('canvas', { color: e.target.value })}
                  />
                  <input
                    className="input"
                    value={globalStyle.background.color}
                    onChange={(e) => updateBackground('canvas', { color: e.target.value })}
                  />
                </div>
              </details>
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
                  onChange={(e) => updateBackground('canvas', { gradientFrom: e.target.value })}
                />
                <input
                  className="input"
                  value={globalStyle.background.gradientFrom}
                  onChange={(e) => updateBackground('canvas', { gradientFrom: e.target.value })}
                />
              </div>
              <div className="color-input-wrap">
                <input
                  className="color-swatch"
                  type="color"
                  value={globalStyle.background.gradientTo}
                  onChange={(e) => updateBackground('canvas', { gradientTo: e.target.value })}
                />
                <input
                  className="input"
                  value={globalStyle.background.gradientTo}
                  onChange={(e) => updateBackground('canvas', { gradientTo: e.target.value })}
                />
              </div>
            </div>
          )}

          {globalStyle.background.type === 'linear-gradient' && (
            <label className="field">
              <span className="field-label">
                <span>Direzione sfumatura</span>
                <span className="field-range">{globalStyle.background.gradientAngle}°</span>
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
        </div>
      )}

      <details className="field collapsible-field" style={{ gap: 8 }}>
        <summary className="field-label collapsible-summary">
          <span>Sfondo locandina</span>
        </summary>
        <div className="field" style={{ gap: 8, marginTop: 6 }}>
          <select
            className="select"
            aria-label="Sfondo locandina"
            value={activeSlotBg.type === 'ambient-blur' ? 'solid' : activeSlotBg.type}
            onChange={(e) =>
              updateBackground('slot', { type: e.target.value as BackgroundStyle['type'] })
            }
          >
            <option value="solid">Colore pieno</option>
            <option value="transparent">Trasparente</option>
            <option value="linear-gradient">Sfumatura lineare</option>
            <option value="radial-gradient">Sfumatura radiale</option>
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
                  onChange={(e) => updateBackground('slot', { gradientFrom: e.target.value })}
                />
                <input
                  className="input"
                  value={activeSlotBg.gradientFrom}
                  onChange={(e) => updateBackground('slot', { gradientFrom: e.target.value })}
                />
              </div>
              <div className="color-input-wrap">
                <input
                  className="color-swatch"
                  type="color"
                  value={activeSlotBg.gradientTo}
                  onChange={(e) => updateBackground('slot', { gradientTo: e.target.value })}
                />
                <input
                  className="input"
                  value={activeSlotBg.gradientTo}
                  onChange={(e) => updateBackground('slot', { gradientTo: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeSlotBg.type === 'linear-gradient' && (
            <label className="field">
              <span className="field-label">
                <span>Direzione sfumatura</span>
                <span className="field-range">{activeSlotBg.gradientAngle}°</span>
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
        </div>
      </details>

      <SpacingFourSidesInput
        label="Spaziatura interna"
        values={activeSlotPad}
        unit={activeSlotPadUnit}
        maxPct={45}
        maxPx={400}
        ariaPrefix="Spaziatura interna"
        unitAriaLabel="Unità spaziatura interna"
        onUniform={() => {
          const nextPad = createUniformSpacing(activeSlotPad.top);
          if (effectiveScope === 'slot' && selectedSlot) {
            dispatch({
              type: 'UPDATE_SLOT_OVERRIDE',
              slotId: selectedSlot.slotId,
              patch: { slotPadding: nextPad, slotPaddingUnit: activeSlotPadUnit },
            });
          } else {
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: { slotPadding: nextPad, slotPaddingUnit: activeSlotPadUnit },
            });
          }
        }}
        onChangeAll={(val) => {
          const nextPad = createUniformSpacing(val);
          if (effectiveScope === 'slot' && selectedSlot) {
            dispatch({
              type: 'UPDATE_SLOT_OVERRIDE',
              slotId: selectedSlot.slotId,
              patch: { slotPadding: nextPad, slotPaddingUnit: activeSlotPadUnit },
            });
          } else {
            dispatch({
              type: 'UPDATE_GLOBAL_STYLE',
              patch: { slotPadding: nextPad, slotPaddingUnit: activeSlotPadUnit },
            });
          }
        }}
        onChangeSide={(side, val) => {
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
        onChangeUnit={(nextUnit) => {
          const maxVal = nextUnit === 'pct' ? 45 : 400;
          const conv = (v: number) =>
            Math.min(maxVal, convertUnitValue(v, activeSlotPadUnit, nextUnit, metrics.slotHeight));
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
    </section>
  );
}
