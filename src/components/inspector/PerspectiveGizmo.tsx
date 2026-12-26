import React, { useRef, useState } from 'react';
import type { CanvasTransform } from '../../domain/transform.ts';
import { NumericInput } from '../NumericField.tsx';

// Standardized 24-patch Macbeth ColorChecker calibration chart hex colors
const MACBETH_PATCHES = [
  '#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa',
  '#d67e2c', '#505ba6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e',
  '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1',
  '#f3f3f2', '#c8c8c8', '#a0a0a0', '#7a7a79', '#555555', '#343434',
];

type AxisKey = 'rotateX' | 'rotateY' | 'rotateZ';

interface PerspectiveGizmoProps {
  transform: CanvasTransform;
  aspectRatio?: number;
  onUpdateAxis: (patch: Partial<Pick<CanvasTransform, AxisKey>>) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function snapTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

const PRECISE_AXES: ReadonlyArray<{
  key: AxisKey;
  label: string;
  min: number;
  max: number;
}> = [
  { key: 'rotateX', label: 'Inclinazione verticale', min: -70, max: 70 },
  { key: 'rotateY', label: 'Inclinazione orizzontale', min: -70, max: 70 },
  { key: 'rotateZ', label: 'Rotazione', min: -180, max: 180 },
];

export function PerspectiveGizmo({ transform, aspectRatio, onUpdateAxis }: PerspectiveGizmoProps) {
  const [mode, setMode] = useState<'gizmo' | 'precise'>('gizmo');
  const [editingAxis, setEditingAxis] = useState<AxisKey | null>(null);
  const draggingRef = useRef<AxisKey | null>(null);

  const rx = transform.rotateX ?? 0;
  const ry = transform.rotateY ?? 0;
  const rz = transform.rotateZ ?? 0;

  const safeRatio =
    aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0
      ? clamp(aspectRatio, 0.45, 2.2)
      : 1.45;
  const maxPlaneDim = 94;
  const planeW = safeRatio >= 1 ? maxPlaneDim : Math.round(maxPlaneDim * safeRatio);
  const planeH = safeRatio >= 1 ? Math.round(maxPlaneDim / safeRatio) : maxPlaneDim;

  const pctX = 50 - (rx / 70) * 42;
  const pctY = 50 + (ry / 70) * 42;
  const rad = ((rz - 90) * Math.PI) / 180;
  const knobLeft = 50 + Math.cos(rad) * 44;
  const knobTop = 50 + Math.sin(rad) * 44;

  const updateBarXFromPointer = (el: HTMLElement, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const norm = (rect.top + rect.height / 2 - clientY) / (rect.height * 0.42);
    onUpdateAxis({ rotateX: snapTo(clamp(norm * 70, -70, 70), 5) });
  };

  const updateBarYFromPointer = (el: HTMLElement, clientX: number) => {
    const rect = el.getBoundingClientRect();
    const norm = (clientX - (rect.left + rect.width / 2)) / (rect.width * 0.42);
    onUpdateAxis({ rotateY: snapTo(clamp(norm * 70, -70, 70), 5) });
  };

  const updateDialZFromPointer = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg > 180) deg -= 360;
    if (deg < -180) deg += 360;
    onUpdateAxis({ rotateZ: snapTo(clamp(deg, -180, 180), 5) });
  };

  const makeDragHandlers = (
    axis: AxisKey,
    onPoint: (el: HTMLElement, e: React.PointerEvent<HTMLDivElement>) => void,
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      draggingRef.current = axis;
      e.currentTarget.setPointerCapture(e.pointerId);
      onPoint(e.currentTarget, e);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (draggingRef.current !== axis) return;
      onPoint(e.currentTarget, e);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (draggingRef.current === axis) draggingRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    onPointerCancel: () => {
      if (draggingRef.current === axis) draggingRef.current = null;
    },
    onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
    },
    onDoubleClick: () => {
      onUpdateAxis({ [axis]: 0 });
    },
  });

  const handleSliderKey = (
    axis: AxisKey,
    current: number,
    min: number,
    max: number,
    invert = false,
  ) => (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 1 : 5;
    let next: number | null = null;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      next = clamp(current + (invert ? -step : step), min, max);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      next = clamp(current + (invert ? step : -step), min, max);
    } else if (e.key === 'Home') {
      next = 0;
    }
    if (next !== null) {
      e.preventDefault();
      onUpdateAxis({ [axis]: next });
    }
  };

  return (
    <div className="perspective-gizmo-panel">
      <div className="scope-bar" role="tablist" aria-label="Modalità controllo prospettiva">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'gizmo'}
          className={`scope-btn ${mode === 'gizmo' ? 'active' : ''}`}
          onClick={() => setMode('gizmo')}
        >
          Controllo visuale
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'precise'}
          className={`scope-btn ${mode === 'precise' ? 'active' : ''}`}
          onClick={() => setMode('precise')}
        >
          Valori precisi
        </button>
      </div>

      {mode === 'gizmo' ? (
        <div className="perspective-gizmo-stage">
          <div className="gizmo-layout">
            {/* Radial dial containing live Macbeth ColorChecker plane */}
            <div className="gizmo-dial-col">
              <div
                className="gizmo-dial"
                role="slider"
                tabIndex={0}
                aria-label="Rotazione"
                aria-valuemin={-180}
                aria-valuemax={180}
                aria-valuenow={rz}
                aria-valuetext={`${rz}°`}
                title="Trascina l'anello per ruotare (scatti di 5°)"
                onKeyDown={handleSliderKey('rotateZ', rz, -180, 180)}
                {...makeDragHandlers('rotateZ', (el, e) =>
                  updateDialZFromPointer(el, e.clientX, e.clientY),
                )}
              >
                <svg className="gizmo-dial-svg" viewBox="0 0 200 200" aria-hidden="true">
                  <circle
                    cx="100"
                    cy="100"
                    r="88"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="1.2"
                    strokeDasharray="2 6"
                  />
                  <line x1="100" y1="6" x2="100" y2="18" stroke="var(--text-secondary)" strokeWidth="1.5" opacity="0.65" />
                  <line x1="194" y1="100" x2="182" y2="100" stroke="var(--text-secondary)" strokeWidth="1.5" opacity="0.4" />
                  <line x1="100" y1="194" x2="100" y2="182" stroke="var(--text-secondary)" strokeWidth="1.5" opacity="0.4" />
                  <line x1="6" y1="100" x2="18" y2="100" stroke="var(--text-secondary)" strokeWidth="1.5" opacity="0.4" />
                  <text
                    x="100"
                    y="30"
                    textAnchor="middle"
                    fill="var(--text-secondary)"
                    fontSize="12"
                    fontFamily="var(--font-mono)"
                    opacity="0.7"
                  >
                    0°
                  </text>
                </svg>

                <div className="gizmo-plane-stage" aria-hidden="true">
                  <div
                    className="gizmo-macbeth-plane"
                    style={{
                      width: planeW,
                      height: planeH,
                      transform: `rotateZ(${rz}deg) rotateY(${ry}deg) rotateX(${rx}deg)`,
                    }}
                  >
                    {MACBETH_PATCHES.map((hex, i) => (
                      <span key={i} className="gizmo-macbeth-chip" style={{ background: hex }} />
                    ))}
                  </div>
                </div>

                <span
                  className="gizmo-dial-knob"
                  aria-hidden="true"
                  style={{ left: `${knobLeft}%`, top: `${knobTop}%` }}
                />
              </div>
              <span className="gizmo-readout">{rz}°</span>
            </div>

            {/* Equal-length vertical bar on the RIGHT so right thumb does not cover preview */}
            <div className="gizmo-bar-v-col">
              <div
                className="gizmo-bar gizmo-bar-v"
                role="slider"
                tabIndex={0}
                aria-label="Inclinazione verticale"
                aria-valuemin={-70}
                aria-valuemax={70}
                aria-valuenow={rx}
                aria-valuetext={`${rx}°`}
                title="Trascina per inclinare su o giù (scatti di 5°)"
                onKeyDown={handleSliderKey('rotateX', rx, -70, 70)}
                {...makeDragHandlers('rotateX', (el, e) => updateBarXFromPointer(el, e.clientY))}
              >
                <span className="gizmo-track-v" aria-hidden="true" />
                <span className="gizmo-center-tick-v" aria-hidden="true" />
                <span
                  className="gizmo-fill-v"
                  aria-hidden="true"
                  style={{
                    top: `${Math.min(50, pctX)}%`,
                    height: `${Math.abs(50 - pctX)}%`,
                  }}
                />
                <span
                  className="gizmo-thumb-v"
                  aria-hidden="true"
                  style={{ top: `${pctX}%` }}
                />
              </div>
              <span className="gizmo-readout">{rx}°</span>
            </div>

            {/* Bottom row: equal-length horizontal bar on the left, horizontal value on the RIGHT */}
            <div
              className="gizmo-bar gizmo-bar-h"
              role="slider"
              tabIndex={0}
              aria-label="Inclinazione orizzontale"
              aria-valuemin={-70}
              aria-valuemax={70}
              aria-valuenow={ry}
              aria-valuetext={`${ry}°`}
              title="Trascina per inclinare a sinistra o destra (scatti di 5°)"
              onKeyDown={handleSliderKey('rotateY', ry, -70, 70)}
              {...makeDragHandlers('rotateY', (el, e) => updateBarYFromPointer(el, e.clientX))}
            >
              <span className="gizmo-track-h" aria-hidden="true" />
              <span className="gizmo-center-tick-h" aria-hidden="true" />
              <span
                className="gizmo-fill-h"
                aria-hidden="true"
                style={{
                  left: `${Math.min(50, pctY)}%`,
                  width: `${Math.abs(pctY - 50)}%`,
                }}
              />
              <span
                className="gizmo-thumb-h"
                aria-hidden="true"
                style={{ left: `${pctY}%` }}
              />
            </div>
            <span className="gizmo-readout gizmo-readout-h">{ry}°</span>
          </div>
        </div>
      ) : (
        <div className="field" style={{ gap: 10 }}>
          {PRECISE_AXES.map(({ key, label, min, max }) => {
            const val = transform[key] ?? 0;
            const progressPct = ((val - min) / (max - min)) * 100;
            return (
              <div key={key} className="field" style={{ gap: 4 }}>
                <span className="field-label">{label}</span>
                <div className="perspective-precise-row">
                  <input
                    className="gizmo-range"
                    type="range"
                    aria-label={label}
                    aria-valuetext={`${val}°`}
                    min={min}
                    max={max}
                    step={1}
                    value={val}
                    style={{ '--slider-progress': `${progressPct}%` } as React.CSSProperties}
                    onChange={(e) => onUpdateAxis({ [key]: Number(e.target.value) })}
                  />
                  {editingAxis === key ? (
                    <NumericInput
                      className="perspective-degree-input no-spinners"
                      value={val}
                      min={min}
                      max={max}
                      step={1}
                      ariaLabel={`${label} manuale`}
                      onCommit={(nextVal) => {
                        onUpdateAxis({ [key]: nextVal });
                        setEditingAxis(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="perspective-degree-input"
                      title="Clicca per inserire un valore preciso"
                      onClick={() => setEditingAxis(key)}
                    >
                      {val}°
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
