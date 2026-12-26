import { RotateCw } from 'lucide-react';
import { GOOGLE_FONT_GROUPS } from '../../domain/fonts.ts';
import type { GridMetrics } from '../../domain/layout.ts';
import { convertUnitValue } from '../../domain/styles.ts';
import type {
  CaptionFontFamily,
  CaptionFontWeight,
  CaptionStyle,
  YearBadgeFormat,
  YearBadgePosition,
  YearBadgeRotation,
  YearBadgeStyle,
} from '../../domain/types.ts';
import { FontPreviewChip } from '../FontPreviewChip.tsx';
import { NumericField } from '../NumericField.tsx';

interface YearBadgeSectionProps {
  activeCaption: CaptionStyle;
  activeYearBadge: YearBadgeStyle;
  yearMode: 'hidden' | 'inline' | 'badge';
  metrics: GridMetrics;
  updateCaptionPatch: (patch: Partial<CaptionStyle>) => void;
  updateYearBadge: (patch: Partial<YearBadgeStyle>) => void;
}

export function YearBadgeSection({
  activeCaption,
  activeYearBadge,
  yearMode,
  metrics,
  updateCaptionPatch,
  updateYearBadge,
}: YearBadgeSectionProps) {
  return (
<section className="inspector-section">
  <h3 className="section-title">Anno</h3>
  <div className="scope-bar cols-3" role="group" aria-label="Modalità anno di uscita">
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
    <div className="notice info" style={{ fontSize: 11.5, alignItems: 'center', justifyContent: 'space-between' }}>
      <span>Il titolo è disattivato.</span>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => updateCaptionPatch({ enabled: true })}
      >
        Attiva titolo
      </button>
    </div>
  )}

  {yearMode === 'badge' && (
    <>
      <div className="field" style={{ gap: 6 }}>
        <div className="inline-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="field-label" style={{ margin: 0 }}>Formato</span>
          <label className="check-inline" style={{ fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={activeYearBadge.parentheses}
              onChange={(e) => updateYearBadge({ parentheses: e.target.checked })}
            />
            <span>Parentesi</span>
          </label>
        </div>
        <div
          role="group"
          aria-label="Formato anno badge"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 6,
          }}
        >
          {(
            [
              ['YYYY', '1994'],
              ['YY_SPLIT', 'split'],
              ['YY', '’94'],
            ] as Array<[YearBadgeFormat, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`chip-btn ${activeYearBadge.format === val ? 'active' : ''}`}
              style={{
                height: 40,
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1.05,
                padding: '0 4px',
              }}
              onClick={() => updateYearBadge({ format: val })}
            >
              {label === 'split' ? (
                <>
                  <span>19</span>
                  <span>94</span>
                </>
              ) : (
                label
              )}
            </button>
          ))}
          <button
            type="button"
            className={`chip-btn ${activeYearBadge.rotation !== 0 ? 'active' : ''}`}
            aria-label={`Ruota in senso orario (${activeYearBadge.rotation}°)`}
            title={`Ruota +90° (attuale: ${activeYearBadge.rotation}°)`}
            style={{
              height: 40,
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              padding: 0,
            }}
            onClick={() =>
              updateYearBadge({
                rotation: ((activeYearBadge.rotation + 90) % 360) as YearBadgeRotation,
              })
            }
          >
            <RotateCw size={14} />
            {activeYearBadge.rotation !== 0 && (
              <span style={{ fontSize: 9.5, fontFamily: 'var(--font-mono)', lineHeight: 1 }}>
                {activeYearBadge.rotation}°
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="field" style={{ gap: 6 }}>
        <span className="field-label">Posizione</span>
        <div className="inline-row" style={{ alignItems: 'center', gap: 10 }}>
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
                className={`pos-cell ${activeYearBadge.position === pos ? 'active' : ''}`}
                aria-label={`Posizione badge ${pos}`}
                onClick={() => updateYearBadge({ position: pos })}
              >
                <span className="visually-hidden" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{glyph}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`chip-btn ${activeYearBadge.position === 'full-slot' ? 'active' : ''}`}
            style={{ flex: 1, minHeight: 36 }}
            onClick={() => updateYearBadge({ position: 'full-slot' })}
          >
            A tutta locandina
          </button>
        </div>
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
              ? '(’95)'
              : '’95'
            : activeYearBadge.parentheses
              ? '(1995)'
              : '1995'
        }
      />

      <NumericField
        label="Dimensione"
        value={activeYearBadge.fontSize}
        min={activeYearBadge.fontSizeUnit === 'pct' ? 1 : 8}
        max={activeYearBadge.fontSizeUnit === 'pct' ? 60 : 320}
        step={activeYearBadge.fontSizeUnit === 'pct' ? 0.5 : 1}
        allowFloat={activeYearBadge.fontSizeUnit === 'pct'}
        unit={activeYearBadge.fontSizeUnit}
        unitAriaLabel="Unità dimensione badge anno"
        ariaLabel="Dimensione font badge anno"
        onUnitChange={(nextUnit) =>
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
        onCommit={(fontSize) => updateYearBadge({ fontSize })}
      />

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

      <div className="row-2" style={{ alignItems: 'end' }}>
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

      <details className="field collapsible-field" style={{ gap: 8 }}>
        <summary className="field-label collapsible-summary">
          <span>Aspetto avanzato badge</span>
        </summary>
        <div className="field" style={{ gap: 8, marginTop: 6 }}>
          <div className="row-2" style={{ alignItems: 'end' }}>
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
        </div>
      </details>
    </>
  )}
</section>
  );
}
