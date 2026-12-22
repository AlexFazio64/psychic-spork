import { describe, expect, it } from 'vitest';
import {
  buildScopedCss,
  captionBackgroundToCss,
  formatCaptionLabel,
  hasStyleOverride,
  resolveSlotStyle,
} from '../domain/styles.ts';
import { createDefaultGlobalStyle } from '../domain/types.ts';

describe('styles domain', () => {
  it('defaults showYear to false and merges global and per-slot caption overrides', () => {
    const global = createDefaultGlobalStyle();
    expect(global.caption.showYear).toBe(false);
    expect(global.caption.placement).toBe('inside');
    expect(global.caption.bgMode).toBe('gradient');

    const override = {
      border: { width: 4, color: '#ffffff' },
      opacity: 0.7,
      caption: { enabled: true, placement: 'outside' as const, showYear: true },
    };

    const resolved = resolveSlotStyle(global, override);
    expect(resolved.border.width).toBe(4);
    expect(resolved.border.color).toBe('#ffffff');
    expect(resolved.border.style).toBe(global.border.style);
    expect(resolved.opacity).toBe(0.7);
    expect(resolved.caption.enabled).toBe(true);
    expect(resolved.caption.placement).toBe('outside');
    expect(resolved.caption.showYear).toBe(true);
    expect(resolved.caption.fontFamily).toBe('sans');
    expect(hasStyleOverride(override)).toBe(true);
    expect(hasStyleOverride({})).toBe(false);
  });

  it('builds gradient, solid, and transparent caption backgrounds and formats optional year', () => {
    const gradBottom = captionBackgroundToCss({
      bgMode: 'gradient',
      bgColor: '#0a0a0d',
      bgOpacity: 0.8,
      edge: 'bottom',
    });
    expect(gradBottom).toContain('linear-gradient(to top,');
    expect(gradBottom).toContain('rgba(10, 10, 13, 0)');

    const gradTop = captionBackgroundToCss({
      bgMode: 'gradient',
      bgColor: '#000000',
      bgOpacity: 0.75,
      edge: 'top',
    });
    expect(gradTop).toContain('linear-gradient(to bottom,');

    expect(
      captionBackgroundToCss({
        bgMode: 'solid',
        bgColor: '#112233',
        bgOpacity: 0.5,
        edge: 'bottom',
      }),
    ).toBe('rgba(17, 34, 51, 0.5)');

    expect(
      captionBackgroundToCss({
        bgMode: 'none',
        bgColor: '#112233',
        bgOpacity: 0.9,
        edge: 'bottom',
      }),
    ).toBe('transparent');

    expect(formatCaptionLabel('Il Padrino', 1972, false)).toEqual({
      title: 'Il Padrino',
      yearSuffix: '',
    });
    expect(formatCaptionLabel('Il Padrino', 1972, true)).toEqual({
      title: 'Il Padrino',
      yearSuffix: ' (1972)',
    });
    expect(formatCaptionLabel('Il Padrino (1972)', 1972, true)).toEqual({
      title: 'Il Padrino (1972)',
      yearSuffix: ' (1972)',
    });
  });

  it('scopes custom CSS rules for bare slot declarations and cell selector blocks', () => {
    const scope = '.collage-root[data-collage-id="demo"]';
    const css = buildScopedCss(
      scope,
      'body { color: red; } .collage-slot { border: 2px solid gold; } </style><script>alert(1)</script>',
      [
        { slotId: 's1', css: 'filter: grayscale(1);' },
        { slotId: 's2', css: '.collage-caption { color: #e0a33b; }' },
      ],
    );

    expect(css).not.toContain('</style>');
    expect(css).toContain(`${scope} { color: red; }`);
    expect(css).toContain(`${scope} .collage-slot { border: 2px solid gold; }`);
    expect(css).toContain(`${scope} [data-slot-id="s1"] { filter: grayscale(1); }`);
    expect(css).toContain(`${scope} [data-slot-cell="s2"] .collage-caption { color: #e0a33b; }`);
  });
});
