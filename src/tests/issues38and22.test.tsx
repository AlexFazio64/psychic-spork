import { describe, expect, it } from 'vitest';
import {
  buildAmbientColorGrid,
  buildAmbientCssBackground,
  computeDominantColorFromPixels,
  rgbToHex,
  tuneAmbientHex,
} from '../domain/colorSort.ts';
import { parseProjectJson } from '../domain/schema.ts';
import { borderColorToCss, resolveSlotStyle, shadowToCss } from '../domain/styles.ts';
import { createDefaultProject } from '../domain/types.ts';
import {
  extractDominantColorsBatch,
  supportsImageWorker,
} from '../workers/imageWorkerClient.ts';

describe('Issues #38 & #22 — Ambient blur, refined slot style & worker fallbacks', () => {
  it('computes dominant color from pixel buffer and ignores transparent pixels', () => {
    // 2 opaque red pixels + 1 transparent blue pixel
    const pixels = new Uint8ClampedArray([
      220, 40, 30, 255,
      200, 30, 20, 255,
      0, 0, 255, 0,
    ]);
    const color = computeDominantColorFromPixels(pixels);
    expect(color).not.toBeNull();
    expect(color!.r).toBeGreaterThan(190);
    expect(color!.b).toBeLessThan(50);
    expect(color!.hex).toBe(rgbToHex(color!.r, color!.g, color!.b));
  });

  it('builds ambient color grid and CSS radial fallback deterministically', () => {
    const grid = buildAmbientColorGrid(
      ['a', 'b', 'c', 'd'],
      2,
      2,
      { a: '#ff0000', b: '#00ff00', c: null },
      '#101012',
    );
    expect(grid).toEqual(['#ff0000', '#00ff00', '#101012', '#101012']);

    const tuned = tuneAmbientHex('#ff0000', 120, 50);
    expect(tuned).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tuned).not.toBe('#ff0000');

    const css = buildAmbientCssBackground(grid, 2, 2, '#101012');
    expect(css).toContain('radial-gradient(');
    expect(css).toContain('#ff0000');
    expect(css).toContain('#00ff00');
    expect(css).toContain('#101012');
  });

  it('supports border opacity and new shadow presets in styles and Zod schema (#22)', () => {
    expect(borderColorToCss('#ffffff', 0.25)).toBe('rgba(255, 255, 255, 0.25)');
    expect(borderColorToCss('#e2a43b', 1)).toBe('#e2a43b');
    expect(shadowToCss('float')).not.toBe('none');
    expect(shadowToCss('sharp')).toBe('6px 6px 0 rgba(0, 0, 0, 0.65)');
    expect(shadowToCss('glow')).not.toBe('none');

    const project = createDefaultProject('Ambient Test');
    project.globalStyle.background.type = 'ambient-blur';
    project.globalStyle.background.ambientBlur = 70;
    project.globalStyle.background.ambientSaturation = 135;
    project.globalStyle.background.ambientBrightness = 60;
    project.globalStyle.border.width = 1;
    project.globalStyle.border.opacity = 0.22;
    project.globalStyle.shadow = 'float';

    const parsed = parseProjectJson(project);
    expect(parsed.ok).toBe(true);

    const resolved = resolveSlotStyle(project.globalStyle, { border: { opacity: 0.5 } }, 600);
    expect(resolved.border.opacity).toBe(0.5);
  });

  it('degrades gracefully when Web Worker / OffscreenCanvas are unavailable (#38)', async () => {
    expect(supportsImageWorker()).toBe(false);
    const out = await extractDominantColorsBatch([], 4);
    expect(out).toEqual({});
  });
});
