import { useEffect, useState } from 'react';
import type { GridMetrics } from '../../domain/layout.ts';
import { convertUnitValue } from '../../domain/styles.ts';
import {
  createUniformRadius,
  type BorderLineStyle,
  type BorderRadius,
  type BorderStyle,
  type GlobalStyle,
  type ShadowPreset,
  type SlotItem,
} from '../../domain/types.ts';
import type { StudioAction } from '../../state/studioContext.tsx';
import { NumericField, NumericInput, UnitSwitch } from '../NumericField.tsx';
import { CornersFourInput } from './SpacingFourSidesInput.tsx';

const FRAME_PRESETS = [
  {
    label: 'Nessuna',
    border: { width: 0, style: 'solid' as BorderLineStyle, opacity: 1 },
    shadow: 'none' as ShadowPreset,
  },
  {
    label: 'Sottile',
    border: { width: 1, style: 'solid' as BorderLineStyle, color: '#ffffff', opacity: 0.24 },
    shadow: 'soft' as ShadowPreset,
  },
  {
    label: 'Cornice',
    border: { width: 3, style: 'solid' as BorderLineStyle, color: '#f2ede8', opacity: 0.9 },
    shadow: 'medium' as ShadowPreset,
  },
  {
    label: 'Rilievo',
    border: { width: 1, style: 'solid' as BorderLineStyle, color: '#ffffff', opacity: 0.14 },
    shadow: 'float' as ShadowPreset,
  },
] as const;

const SHADOW_PRESETS: Array<{ value: ShadowPreset; label: string; previewShadow: string }> = [
  { value: 'none', label: 'Nessuna', previewShadow: 'none' },
  { value: 'soft', label: 'Morbida', previewShadow: '0 2px 5px rgba(0, 0, 0, 0.34)' },
  { value: 'medium', label: 'Media', previewShadow: '0 3px 8px rgba(0, 0, 0, 0.48)' },
  { value: 'dramatic', label: 'Profonda', previewShadow: '0 5px 12px rgba(0, 0, 0, 0.68)' },
  { value: 'float', label: 'Sospesa', previewShadow: '0 8px 10px -4px rgba(0, 0, 0, 0.58)' },
  { value: 'sharp', label: 'Netta', previewShadow: '3px 3px 0 rgba(0, 0, 0, 0.56)' },
  { value: 'glow', label: 'Alone', previewShadow: '0 0 8px rgba(220, 104, 75, 0.62)' },
  { value: 'inset', label: 'Interna', previewShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.62)' },
];

function areCornersUniform(r: BorderRadius): boolean {
  return (
    r.topLeft === r.topRight &&
    r.topLeft === r.bottomRight &&
    r.topLeft === r.bottomLeft
  );
}

interface FrameShadowSectionProps {
  effectiveScope: 'global' | 'slot';
  globalStyle: GlobalStyle;
  selectedSlot: SlotItem | null;
  activeBorder: BorderStyle;
  activeShadow: ShadowPreset;
  activeOpacity: number;
  metrics: GridMetrics;
  dispatch: React.Dispatch<StudioAction>;
}

export function FrameShadowSection({
  effectiveScope,
  globalStyle,
  selectedSlot,
  activeBorder,
  activeShadow,
  activeOpacity,
  metrics,
  dispatch,
}: FrameShadowSectionProps) {
  const [cornerMode, setCornerMode] = useState<'uniform' | 'individual'>(() =>
    areCornersUniform(activeBorder.radius) ? 'uniform' : 'individual',
  );

  // Sync automatically if switching to a slot that has asymmetric corners
  useEffect(() => {
    if (!areCornersUniform(activeBorder.radius)) {
      setCornerMode('individual');
    }
  }, [
    selectedSlot?.slotId,
    activeBorder.radius.topLeft,
    activeBorder.radius.topRight,
    activeBorder.radius.bottomRight,
    activeBorder.radius.bottomLeft,
  ]);

  const borderVisible = activeBorder.style !== 'none' && activeBorder.width > 0;

  const commitBorder = (patch: Partial<BorderStyle>) => {
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { border: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { border: { ...globalStyle.border, ...patch } },
      });
    }
  };

  return (
    <section className="inspector-section">
      <h3 className="section-title">Cornice e ombra</h3>

      <div className="field">
        <span className="field-label">Modelli rapidi</span>
        <div className="filter-chips" role="group" aria-label="Modelli rapidi cornice e ombra">
          {FRAME_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip-btn"
              onClick={() => {
                if (effectiveScope === 'slot' && selectedSlot) {
                  dispatch({
                    type: 'UPDATE_SLOT_OVERRIDE',
                    slotId: selectedSlot.slotId,
                    patch: { border: preset.border, shadow: preset.shadow },
                  });
                } else {
                  dispatch({
                    type: 'UPDATE_GLOBAL_STYLE',
                    patch: {
                      border: { ...globalStyle.border, ...preset.border },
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
          ariaLabel="Spessore cornice"
          onCommit={(width) => commitBorder({ width })}
        />
        <label className="field">
          <span className="field-label">Tratto</span>
          <select
            className="select"
            aria-label="Tratto cornice"
            value={activeBorder.style}
            onChange={(e) => {
              const style = e.target.value as BorderLineStyle;
              // Double border requires at least 3px to render two visible hairlines
              if (style === 'double' && activeBorder.width < 3) {
                commitBorder({ style, width: 3 });
              } else {
                commitBorder({ style });
              }
            }}
          >
            <option value="none">Nessuna</option>
            <option value="solid">Continua</option>
            <option value="dashed">Tratteggiata</option>
            <option value="dotted">Punteggiata</option>
            <option value="double">Doppia</option>
          </select>
        </label>
      </div>

      {borderVisible && (
        <>
          <div className="color-input-wrap">
            <input
              className="color-swatch"
              type="color"
              aria-label="Colore cornice"
              value={activeBorder.color}
              onChange={(e) => commitBorder({ color: e.target.value })}
            />
            <input
              className="input"
              aria-label="Valore esadecimale colore cornice"
              value={activeBorder.color}
              onChange={(e) => commitBorder({ color: e.target.value })}
            />
          </div>

          <label className="field">
            <span className="field-label">
              <span>Opacità cornice</span>
              <span className="field-range">{Math.round((activeBorder.opacity ?? 1) * 100)}%</span>
            </span>
            <input
              type="range"
              aria-label="Opacità cornice"
              min={0}
              max={1}
              step={0.05}
              value={activeBorder.opacity ?? 1}
              onChange={(e) => commitBorder({ opacity: Number(e.target.value) })}
            />
          </label>
        </>
      )}

      {/* Angoli smussati with Uniforme / Singoli toggle (default Uniforme) */}
      <div className="field" style={{ gap: 8 }}>
        <div className="field-label">
          <span className="field-label-text">
            <span>Angoli smussati</span>
            <span className="field-range">
              0–{activeBorder.radiusUnit === 'pct' ? '50%' : '300px'}
            </span>
          </span>
          <UnitSwitch
            unit={activeBorder.radiusUnit}
            ariaLabel="Unità angoli smussati"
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
              commitBorder({ radius: nextRadius, radiusUnit: nextUnit });
            }}
          />
        </div>

        <div className="scope-bar" role="group" aria-label="Modalità angoli smussati">
          <button
            type="button"
            className={`scope-btn ${cornerMode === 'uniform' ? 'active' : ''}`}
            onClick={() => {
              setCornerMode('uniform');
              commitBorder({
                radius: createUniformRadius(activeBorder.radius.topLeft),
                radiusUnit: activeBorder.radiusUnit,
              });
            }}
          >
            Uniforme
          </button>
          <button
            type="button"
            className={`scope-btn ${cornerMode === 'individual' ? 'active' : ''}`}
            onClick={() => setCornerMode('individual')}
          >
            Singoli
          </button>
        </div>

        {cornerMode === 'uniform' ? (
          <div className="inline-row" style={{ gap: 8 }}>
            <input
              style={{ flex: 1, minWidth: 0 }}
              type="range"
              aria-label="Raggio angoli smussati"
              min={0}
              max={activeBorder.radiusUnit === 'pct' ? 25 : 120}
              step={activeBorder.radiusUnit === 'pct' ? 0.5 : 1}
              value={Math.min(
                activeBorder.radiusUnit === 'pct' ? 25 : 120,
                activeBorder.radius.topLeft,
              )}
              onChange={(e) =>
                commitBorder({
                  radius: createUniformRadius(Number(e.target.value)),
                  radiusUnit: activeBorder.radiusUnit,
                })
              }
            />
            <NumericInput
              style={{ width: 74, flexShrink: 0 }}
              value={activeBorder.radius.topLeft}
              min={0}
              max={activeBorder.radiusUnit === 'pct' ? 50 : 300}
              step={activeBorder.radiusUnit === 'pct' ? 0.5 : 1}
              allowFloat={activeBorder.radiusUnit === 'pct'}
              ariaLabel="Valore angoli smussati"
              onCommit={(val) =>
                commitBorder({
                  radius: createUniformRadius(val),
                  radiusUnit: activeBorder.radiusUnit,
                })
              }
            />
          </div>
        ) : (
          <CornersFourInput
            values={activeBorder.radius}
            unit={activeBorder.radiusUnit}
            maxPct={50}
            maxPx={300}
            onChangeCorner={(corner, val) =>
              commitBorder({
                radius: { ...activeBorder.radius, [corner]: val },
                radiusUnit: activeBorder.radiusUnit,
              })
            }
          />
        )}
      </div>

      {/* 2x4 Visual Shadow Preset Grid */}
      <div className="field">
        <span className="field-label">Ombra</span>
        <div className="shadow-preset-grid" role="group" aria-label="Modello ombra">
          {SHADOW_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              className={`shadow-preset-btn ${activeShadow === preset.value ? 'active' : ''}`}
              aria-pressed={activeShadow === preset.value}
              onClick={() => {
                if (effectiveScope === 'slot' && selectedSlot) {
                  dispatch({
                    type: 'UPDATE_SLOT_OVERRIDE',
                    slotId: selectedSlot.slotId,
                    patch: { shadow: preset.value },
                  });
                } else {
                  dispatch({
                    type: 'UPDATE_GLOBAL_STYLE',
                    patch: { shadow: preset.value },
                  });
                }
              }}
            >
              <span
                className="shadow-preset-chip"
                style={{ boxShadow: preset.previewShadow }}
                aria-hidden="true"
              />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span className="field-label">
          <span>Opacità locandina</span>
          <span className="field-range">{Math.round(activeOpacity * 100)}%</span>
        </span>
        <input
          type="range"
          aria-label="Opacità locandina"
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
    </section>
  );
}
