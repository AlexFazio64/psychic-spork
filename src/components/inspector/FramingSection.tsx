import type { ObjectFitMode, SlotItem } from '../../domain/types.ts';
import type { StudioAction } from '../../state/studioContext.tsx';

const POSITIONS = [
  'left top',
  'center top',
  'right top',
  'left center',
  'center center',
  'right center',
  'left bottom',
  'center bottom',
  'right bottom',
];

const POSITION_LABELS: Record<string, string> = {
  'left top': 'In alto a sinistra',
  'center top': 'In alto al centro',
  'right top': 'In alto a destra',
  'left center': 'Al centro a sinistra',
  'center center': 'Centro',
  'right center': 'Al centro a destra',
  'left bottom': 'In basso a sinistra',
  'center bottom': 'In basso al centro',
  'right bottom': 'In basso a destra',
};

const POSITION_ALIASES: Record<string, string> = {
  '0% 0%': 'left top',
  '50% 0%': 'center top',
  '100% 0%': 'right top',
  '0% 50%': 'left center',
  '50% 50%': 'center center',
  '100% 50%': 'right center',
  '0% 100%': 'left bottom',
  '50% 100%': 'center bottom',
  '100% 100%': 'right bottom',
};

function normalizeObjectPosition(pos: string): string {
  const key = pos.trim().toLowerCase().replace(/\s+/g, ' ');
  return POSITION_ALIASES[key] ?? key;
}

interface FramingSectionProps {
  effectiveScope: 'global' | 'slot';
  selectedSlot: SlotItem | null;
  activeFit: ObjectFitMode;
  activePos: string;
  slotZoom: number;
  slotRotation: number;
  dispatch: React.Dispatch<StudioAction>;
}

export function FramingSection({
  effectiveScope,
  selectedSlot,
  activeFit,
  activePos,
  slotZoom,
  slotRotation,
  dispatch,
}: FramingSectionProps) {
  const isStretched = activeFit === 'fill';
  const normalizedPos = normalizeObjectPosition(activePos);

  return (
    <section className="inspector-section">
      <h3 className="section-title">Inquadratura</h3>

      <div className="field">
        <span className="field-label">Adattamento immagine</span>
        <div className="scope-bar cols-3" role="group" aria-label="Adattamento immagine">
          {(
            [
              ['cover', 'Riempi'],
              ['contain', 'Intera'],
              ['fill', 'Allunga'],
            ] as Array<[ObjectFitMode, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`scope-btn ${activeFit === val ? 'active' : ''}`}
              onClick={() => {
                if (effectiveScope === 'slot' && selectedSlot) {
                  dispatch({
                    type: 'UPDATE_SLOT_OVERRIDE',
                    slotId: selectedSlot.slotId,
                    patch: { objectFit: val },
                  });
                } else {
                  dispatch({ type: 'UPDATE_GLOBAL_STYLE', patch: { objectFit: val } });
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="inline-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div className="field" style={{ flex: 1 }}>
          <span className="field-label">Allineamento</span>
          {isStretched ? (
            <p className="field-hint">
              Non attivo con Allunga.
            </p>
          ) : (
            <p className="field-hint">
              {POSITION_LABELS[normalizedPos] ?? normalizedPos}
            </p>
          )}
        </div>

        <div className="pos-grid" role="group" aria-label="Allineamento immagine">
          {POSITIONS.map((pos) => (
            <button
              key={pos}
              type="button"
              disabled={isStretched}
              className={`pos-cell ${normalizedPos === pos ? 'active' : ''}`}
              title={POSITION_LABELS[pos] ?? pos}
              aria-label={POSITION_LABELS[pos] ?? pos}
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

      {effectiveScope === 'slot' && selectedSlot && (
        <div className="row-2">
          <label className="field">
            <span className="field-label">
              <span>Ingrandimento</span>
              <span className="field-range">{slotZoom.toFixed(2)}×</span>
            </span>
            <input
              type="range"
              aria-label="Ingrandimento locandina"
              disabled={isStretched}
              min={1}
              max={2.4}
              step={0.05}
              value={slotZoom}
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
              <span>Inclinazione</span>
              <span className="field-range">{slotRotation}°</span>
            </span>
            <input
              type="range"
              aria-label="Inclinazione locandina"
              min={-15}
              max={15}
              step={0.5}
              value={slotRotation}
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
  );
}
