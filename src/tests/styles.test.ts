import { describe, expect, it } from 'vitest';
import { GOOGLE_FONT_CATALOG, GOOGLE_FONT_GROUPS } from '../domain/fonts.ts';
import {
  buildScopedCss,
  captionBackgroundToCss,
  captionFontFamilyToCss,
  convertUnitValue,
  formatCaptionLabel,
  hasStyleOverride,
  resolveLengthPx,
  resolveSlotStyle,
} from '../domain/styles.ts';
import { createDefaultGlobalStyle } from '../domain/types.ts';

describe('styles domain', () => {
  it('defaults showYear to false, defaults new units to pct, and merges global/slot overrides', () => {
    const global = createDefaultGlobalStyle();
    expect(global.caption.showYear).toBe(false);
    expect(global.caption.placement).toBe('inside');
    expect(global.caption.bgMode).toBe('gradient');
    expect(global.caption.fontSizeUnit).toBe('pct');
    expect(global.caption.paddingYUnit).toBe('pct');
    expect(global.outerPaddingUnit).toBe('pct');
    expect(global.gapUnit).toBe('pct');
    expect(global.slotPaddingUnit).toBe('pct');
    expect(global.border.radiusUnit).toBe('pct');

    const override = {
      border: { width: 4, color: '#ffffff' },
      opacity: 0.7,
      caption: { enabled: true, placement: 'outside' as const, showYear: true },
    };

    const resolved = resolveSlotStyle(global, override, 600);
    expect(resolved.border.width).toBe(4);
    expect(resolved.border.color).toBe('#ffffff');
    expect(resolved.border.style).toBe(global.border.style);
    expect(resolved.opacity).toBe(0.7);
    expect(resolved.caption.enabled).toBe(true);
    expect(resolved.caption.placement).toBe('outside');
    expect(resolved.caption.showYear).toBe(true);
    expect(resolved.caption.fontFamily).toBe('sans');
    expect(resolved.captionFontSizePx).toBeCloseTo(19.2, 1);
    expect(hasStyleOverride(override)).toBe(true);
    expect(hasStyleOverride({})).toBe(false);
  });

  it('converts and resolves percentage and pixel units relative to slotHeight', () => {
    expect(resolveLengthPx(10, 'pct', 600)).toBe(60);
    expect(resolveLengthPx(24, 'px', 600)).toBe(24);
    expect(convertUnitValue(60, 'px', 'pct', 600)).toBe(10);
    expect(convertUnitValue(10, 'pct', 'px', 600)).toBe(60);
    expect(convertUnitValue(15, 'px', 'px', 600)).toBe(15);
    expect(convertUnitValue(10, 'pct', 'pct', 600)).toBe(10);
  });

  it('exposes 25 curated Google Fonts grouped into 4 categories', () => {
    expect(GOOGLE_FONT_CATALOG.length).toBe(25);
    expect(GOOGLE_FONT_GROUPS.length).toBe(4);
    expect(captionFontFamilyToCss('bebas-neue')).toContain('Bebas Neue');
    expect(captionFontFamilyToCss('cinzel')).toContain('Cinzel');
    expect(captionFontFamilyToCss('serif')).toContain('Playfair Display');
    expect(captionFontFamilyToCss('display')).toContain('Oswald');
    expect(captionFontFamilyToCss('mono')).toContain('JetBrains Mono');
    expect(captionFontFamilyToCss('unknown-font')).toContain('Inter');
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

  it('preserves safe Google Fonts @import (including semicolons inside URL) and strips unsafe @import', () => {
    const scope = '.collage-root[data-collage-id="demo"]';
    const css = buildScopedCss(
      scope,
      `
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&display=swap');
        @import url('https://evil.example/steal.css');
        @charset "UTF-8";
        body { color: red; }
        .collage-slot { border: 2px solid gold; }
        </style><script>alert(1)</script>
      `,
      [
        { slotId: 's1', css: 'filter: grayscale(1);' },
        { slotId: 's2', css: '.collage-caption { color: #e0a33b; }' },
      ],
    );

    expect(css).not.toContain('</style>');
    expect(css).not.toContain('evil.example');
    expect(css).not.toContain('@charset');
    expect(css.startsWith("@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&display=swap');")).toBe(true);
    expect(css).toContain(`${scope} { color: red; }`);
    expect(css).toContain(`${scope} .collage-slot { border: 2px solid gold; }`);
    expect(css).toContain(`${scope} [data-slot-id="s1"] { filter: grayscale(1); }`);
    expect(css).toContain(`${scope} [data-slot-cell="s2"] .collage-caption { color: #e0a33b; }`);
  });
});
