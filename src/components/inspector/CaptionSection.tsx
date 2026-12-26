import { AlignCenter, AlignLeft, AlignRight, Italic } from 'lucide-react';
import { GOOGLE_FONT_GROUPS } from '../../domain/fonts.ts';
import type { GridMetrics } from '../../domain/layout.ts';
import { convertUnitValue } from '../../domain/styles.ts';
import type {
  CaptionFontFamily,
  CaptionFontWeight,
  CaptionStyle,
  GlobalStyle,
  SlotItem,
} from '../../domain/types.ts';
import type { StudioAction } from '../../state/studioContext.tsx';
import { FontPreviewChip } from '../FontPreviewChip.tsx';
import { NumericField } from '../NumericField.tsx';

interface CaptionSectionProps {
  effectiveScope: 'global' | 'slot';
  globalStyle: GlobalStyle;
  selectedSlot: SlotItem | null;
  activeCaption: CaptionStyle;
  metrics: GridMetrics;
  dispatch: React.Dispatch<StudioAction>;
}

export function CaptionSection({
  effectiveScope,
  globalStyle,
  selectedSlot,
  activeCaption,
  metrics,
  dispatch,
}: CaptionSectionProps) {
  return (
<section className="inspector-section">
  <h3 className="section-title">Didascalia</h3>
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
    <span>Mostra didascalia</span>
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
          <span className="field-label">Testo personalizzato</span>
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
        <span className="field-label">Posizione</span>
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
  );
}
