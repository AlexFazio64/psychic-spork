import { describe, expect, it } from 'vitest';
import {
  buildScopedCss,
  hasStyleOverride,
  resolveSlotStyle,
} from '../domain/styles.ts';
import { createDefaultGlobalStyle } from '../domain/types.ts';

describe('styles domain', () => {
  it('merges global and per-slot overrides deterministically', () => {
    const global = createDefaultGlobalStyle();
    const override = {
      border: { width: 4, color: '#ffffff' },
      opacity: 0.7,
    };

    const resolved = resolveSlotStyle(global, override);
    expect(resolved.border.width).toBe(4);
    expect(resolved.border.color).toBe('#ffffff');
    expect(resolved.border.style).toBe(global.border.style);
    expect(resolved.opacity).toBe(0.7);
    expect(hasStyleOverride(override)).toBe(true);
    expect(hasStyleOverride({})).toBe(false);
  });

  it('scopes custom CSS rules and prevents style tag breakout', () => {
    const scope = '.collage-root[data-collage-id="demo"]';
    const css = buildScopedCss(
      scope,
      'body { color: red; } .collage-slot { border: 2px solid gold; } </style><script>alert(1)</script>',
      [{ slotId: 's1', css: 'filter: grayscale(1);' }],
      true,
    );

    expect(css).not.toContain('</style>');
    expect(css).toContain(`${scope} { color: red; }`);
    expect(css).toContain(`${scope} .collage-slot { border: 2px solid gold; }`);
    expect(css).toContain(`${scope} [data-slot-id="s1"] { filter: grayscale(1); }`);
  });

  it('returns empty string when custom CSS is disabled', () => {
    const css = buildScopedCss('.scope', '.collage-slot { opacity: 0.5; }', [], false);
    expect(css).toBe('');
  });
});
