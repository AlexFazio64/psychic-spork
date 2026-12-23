import React, { useEffect, useId, useRef, useState } from 'react';
import type { SizeUnit } from '../domain/types.ts';

function formatDraft(val: number, allowFloat: boolean): string {
  if (!Number.isFinite(val)) return '';
  if (allowFloat) {
    return String(Math.round(val * 100) / 100);
  }
  return String(Math.round(val));
}

function parseDraft(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized || normalized === '-' || normalized === '.' || normalized === '-.') {
    return null;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function isIntermediateDecimal(raw: string): boolean {
  const t = raw.trim();
  return t.endsWith('.') || t.endsWith(',') || t === '-' || t === '';
}

function clampAndRound(val: number, min: number, max: number, allowFloat: boolean): number {
  const clamped = Math.min(max, Math.max(min, val));
  return allowFloat ? Math.round(clamped * 100) / 100 : Math.round(clamped);
}

export interface UnitSwitchProps {
  unit: SizeUnit;
  onChange: (next: SizeUnit) => void;
  ariaLabel: string;
}

export function UnitSwitch({ unit, onChange, ariaLabel }: UnitSwitchProps) {
  return (
    <span className="unit-switch" role="group" aria-label={ariaLabel}>
      <button
        type="button"
        className={`unit-btn ${unit === 'pct' ? 'active' : ''}`}
        aria-pressed={unit === 'pct'}
        title="Percentuale rispetto all'altezza dello slot (%)"
        onClick={() => {
          if (unit !== 'pct') onChange('pct');
        }}
      >
        %
      </button>
      <button
        type="button"
        className={`unit-btn ${unit === 'px' ? 'active' : ''}`}
        aria-pressed={unit === 'px'}
        title="Pixel assoluti (px)"
        onClick={() => {
          if (unit !== 'px') onChange('px');
        }}
      >
        px
      </button>
    </span>
  );
}

export interface NumericInputProps {
  id?: string;
  name?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  allowFloat?: boolean;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  onCommit: (next: number) => void;
}

export function NumericInput({
  id,
  name,
  value,
  min,
  max,
  step = 1,
  allowFloat = false,
  ariaLabel,
  title,
  placeholder,
  className = 'input',
  style,
  disabled = false,
  onCommit,
}: NumericInputProps) {
  const [draft, setDraft] = useState<string>(() => formatDraft(value, allowFloat));
  const focusedRef = useRef(false);

  // Sincronizza il testo con le modifiche esterne (es. toggle %/px, slider, cambio slot)
  // senza mai interferire mentre l'utente sta digitando.
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(formatDraft(value, allowFloat));
    }
  }, [value, allowFloat]);

  const parsedCurrent = parseDraft(draft);
  const isOutOfRange =
    draft.trim() !== '' &&
    !isIntermediateDecimal(draft) &&
    (parsedCurrent === null || parsedCurrent < min || parsedCurrent > max);

  const commitDraft = (raw: string) => {
    const parsed = parseDraft(raw);
    if (parsed === null) {
      setDraft(formatDraft(value, allowFloat));
      return;
    }
    const next = clampAndRound(parsed, min, max, allowFloat);
    setDraft(formatDraft(next, allowFloat));
    if (next !== value) {
      onCommit(next);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft(draft);
      e.currentTarget.blur();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(formatDraft(value, allowFloat));
      e.currentTarget.blur();
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = parsedCurrent ?? value;
      const delta = e.key === 'ArrowUp' ? step : -step;
      const multiplier = e.shiftKey ? 5 : 1;
      const next = clampAndRound(base + delta * multiplier, min, max, allowFloat);
      setDraft(formatDraft(next, allowFloat));
      onCommit(next);
    }
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode={allowFloat ? 'decimal' : 'numeric'}
      autoComplete="off"
      spellCheck={false}
      disabled={disabled}
      value={draft}
      title={title}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={isOutOfRange ? 'true' : 'false'}
      className={`${className} ${isOutOfRange ? 'is-out-of-range' : ''}`.trim()}
      style={style}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        commitDraft(draft);
      }}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setDraft(nextRaw);
        if (isIntermediateDecimal(nextRaw)) return;
        const parsed = parseDraft(nextRaw);
        if (parsed !== null && parsed >= min && parsed <= max) {
          const rounded = allowFloat ? Math.round(parsed * 100) / 100 : Math.round(parsed);
          onCommit(rounded);
        }
      }}
      onKeyDown={handleKeyDown}
    />
  );
}

export interface NumericFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  allowFloat?: boolean;
  unit?: SizeUnit;
  unitSuffix?: string;
  onUnitChange?: (next: SizeUnit) => void;
  unitAriaLabel?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onCommit: (next: number) => void;
}

export function NumericField({
  label,
  value,
  min,
  max,
  step = 1,
  allowFloat = false,
  unit,
  unitSuffix,
  onUnitChange,
  unitAriaLabel,
  ariaLabel,
  disabled = false,
  onCommit,
}: NumericFieldProps) {
  const inputId = useId();
  const suffix = unitSuffix ?? (unit === 'pct' ? '%' : unit === 'px' ? 'px' : '');

  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={inputId} className="field-label-text">
          <span>{label}</span>
          <span className="field-range">
            {min}–{max}
            {suffix}
          </span>
        </label>
        {unit && onUnitChange && (
          <UnitSwitch
            unit={unit}
            onChange={onUnitChange}
            ariaLabel={unitAriaLabel ?? `Unità per ${label}`}
          />
        )}
      </div>
      <NumericInput
        id={inputId}
        value={value}
        min={min}
        max={max}
        step={step}
        allowFloat={allowFloat}
        ariaLabel={ariaLabel}
        disabled={disabled}
        onCommit={onCommit}
      />
    </div>
  );
}
