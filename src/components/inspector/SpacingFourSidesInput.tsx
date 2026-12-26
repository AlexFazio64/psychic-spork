import { useEffect, useState } from 'react';
import type { BorderRadius, BoxSpacing, SizeUnit } from '../../domain/types.ts';
import { NumericInput, UnitSwitch } from '../NumericField.tsx';

function SideIcon({ side }: { side: keyof BoxSpacing }) {
  const strokeTop = side === 'top' ? 'var(--accent)' : 'currentColor';
  const strokeRight = side === 'right' ? 'var(--accent)' : 'currentColor';
  const strokeBottom = side === 'bottom' ? 'var(--accent)' : 'currentColor';
  const strokeLeft = side === 'left' ? 'var(--accent)' : 'currentColor';
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <line x1="2" y1="2" x2="12" y2="2" stroke={strokeTop} strokeWidth={side === 'top' ? 2.2 : 1.1} opacity={side === 'top' ? 1 : 0.45} />
      <line x1="12" y1="2" x2="12" y2="12" stroke={strokeRight} strokeWidth={side === 'right' ? 2.2 : 1.1} opacity={side === 'right' ? 1 : 0.45} />
      <line x1="2" y1="12" x2="12" y2="12" stroke={strokeBottom} strokeWidth={side === 'bottom' ? 2.2 : 1.1} opacity={side === 'bottom' ? 1 : 0.45} />
      <line x1="2" y1="2" x2="2" y2="12" stroke={strokeLeft} strokeWidth={side === 'left' ? 2.2 : 1.1} opacity={side === 'left' ? 1 : 0.45} />
    </svg>
  );
}

function CornerIcon({ corner }: { corner: keyof BorderRadius }) {
  const paths: Record<keyof BorderRadius, string> = {
    topLeft: 'M3 11 V5 A2 2 0 0 1 5 3 H11',
    topRight: 'M3 3 H9 A2 2 0 0 1 11 5 V11',
    bottomRight: 'M11 3 V9 A2 2 0 0 1 9 11 H3',
    bottomLeft: 'M11 11 H5 A2 2 0 0 1 3 9 V3',
  };
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1" opacity="0.28" />
      <path d={paths[corner]} stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function areSidesEqual(v: BoxSpacing): boolean {
  return v.top === v.right && v.top === v.bottom && v.top === v.left;
}

const SIDE_META: Array<{ key: keyof BoxSpacing; label: string }> = [
  { key: 'top', label: 'Alto' },
  { key: 'right', label: 'Destra' },
  { key: 'bottom', label: 'Basso' },
  { key: 'left', label: 'Sinistra' },
];

const CORNER_META: Array<{ key: keyof BorderRadius; label: string }> = [
  { key: 'topLeft', label: 'In alto a sinistra' },
  { key: 'topRight', label: 'In alto a destra' },
  { key: 'bottomRight', label: 'In basso a destra' },
  { key: 'bottomLeft', label: 'In basso a sinistra' },
];

interface SpacingFourSidesInputProps {
  label: string;
  values: BoxSpacing;
  unit: SizeUnit;
  maxPct: number;
  maxPx: number;
  ariaPrefix: string;
  unitAriaLabel: string;
  onChangeSide: (side: keyof BoxSpacing, value: number) => void;
  onUniform: () => void;
  onChangeUnit: (next: SizeUnit) => void;
}

export function SpacingFourSidesInput({
  label,
  values,
  unit,
  maxPct,
  maxPx,
  ariaPrefix,
  unitAriaLabel,
  onChangeSide,
  onUniform,
  onChangeUnit,
}: SpacingFourSidesInputProps) {
  const max = unit === 'pct' ? maxPct : maxPx;
  const allEqual = areSidesEqual(values);
  const [mode, setMode] = useState<'uniform' | 'individual'>(() =>
    allEqual ? 'uniform' : 'individual',
  );

  useEffect(() => {
    if (!allEqual) {
      setMode('individual');
    }
  }, [allEqual]);

  return (
    <div className="field" style={{ gap: 8 }}>
      <div className="field-label">
        <span className="field-label-text">
          <span>{label}</span>
          <span className="field-range">
            0–{max}
            {unit === 'pct' ? '%' : 'px'}
          </span>
        </span>
        <div className="inline-row" style={{ gap: 4 }}>
          {!allEqual && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 22, padding: '0 6px', fontSize: 10.5 }}
              onClick={onUniform}
            >
              Distribuisci
            </button>
          )}
          <UnitSwitch unit={unit} ariaLabel={unitAriaLabel} onChange={onChangeUnit} />
        </div>
      </div>

      <div className="scope-bar" role="group" aria-label={`Modalità ${label.toLowerCase()}`}>
        <button
          type="button"
          className={`scope-btn ${mode === 'uniform' ? 'active' : ''}`}
          onClick={() => {
            setMode('uniform');
            if (!allEqual) onUniform();
          }}
        >
          Uniforme
        </button>
        <button
          type="button"
          className={`scope-btn ${mode === 'individual' ? 'active' : ''}`}
          onClick={() => setMode('individual')}
        >
          Singoli
        </button>
      </div>

      {mode === 'uniform' ? (
        <div className="inline-row" style={{ gap: 8 }}>
          <input
            style={{ flex: 1, minWidth: 0 }}
            type="range"
            aria-label={`${ariaPrefix} uniforme`}
            min={0}
            max={unit === 'pct' ? Math.min(25, max) : Math.min(120, max)}
            step={unit === 'pct' ? 0.5 : 1}
            value={Math.min(unit === 'pct' ? Math.min(25, max) : Math.min(120, max), values.top)}
            onChange={(e) => {
              const val = Number(e.target.value);
              onChangeSide('top', val);
              onChangeSide('right', val);
              onChangeSide('bottom', val);
              onChangeSide('left', val);
            }}
          />
          <NumericInput
            style={{ width: 74, flexShrink: 0 }}
            value={values.top}
            min={0}
            max={max}
            step={unit === 'pct' ? 0.5 : 1}
            allowFloat={unit === 'pct'}
            ariaLabel={`Valore ${ariaPrefix.toLowerCase()} uniforme`}
            onCommit={(val) => {
              onChangeSide('top', val);
              onChangeSide('right', val);
              onChangeSide('bottom', val);
              onChangeSide('left', val);
            }}
          />
        </div>
      ) : (
        <div className="side-box-grid">
          {SIDE_META.map(({ key, label: sideLabel }) => (
            <div key={key} className="side-box-item">
              <span className="side-box-icon" title={sideLabel}>
                <SideIcon side={key} />
              </span>
              <NumericInput
                value={values[key]}
                min={0}
                max={max}
                step={unit === 'pct' ? 0.5 : 1}
                allowFloat={unit === 'pct'}
                title={sideLabel}
                ariaLabel={`${ariaPrefix} ${sideLabel.toLowerCase()}`}
                onCommit={(val) => onChangeSide(key, val)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface CornersFourInputProps {
  values: BorderRadius;
  unit: SizeUnit;
  maxPct: number;
  maxPx: number;
  onChangeCorner: (corner: keyof BorderRadius, value: number) => void;
}

export function CornersFourInput({
  values,
  unit,
  maxPct,
  maxPx,
  onChangeCorner,
}: CornersFourInputProps) {
  const max = unit === 'pct' ? maxPct : maxPx;
  return (
    <div className="side-box-grid">
      {CORNER_META.map(({ key, label }) => (
        <div key={key} className="side-box-item">
          <span className="side-box-icon" title={label}>
            <CornerIcon corner={key} />
          </span>
          <NumericInput
            value={values[key]}
            min={0}
            max={max}
            step={unit === 'pct' ? 0.5 : 1}
            allowFloat={unit === 'pct'}
            title={label}
            ariaLabel={`Angolo ${label.toLowerCase()}`}
            onCommit={(val) => onChangeCorner(key, val)}
          />
        </div>
      ))}
    </div>
  );
}
