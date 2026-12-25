import { describe, expect, it } from 'vitest';
import {
  clearDominantColorCache,
  computeDominantColorFromPixels,
  DOMINANT_COLOR_ALGORITHMS,
  getCachedDominantColor,
  setCachedDominantColor,
} from '../domain/colorSort.ts';
import { parseProjectJson } from '../domain/schema.ts';
import { createDefaultProject } from '../domain/types.ts';

function makeBorderVsCenterImage(
  w: number,
  h: number,
  border: [number, number, number],
  center: [number, number, number],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const isCenter = x >= w * 0.25 && x < w * 0.75 && y >= h * 0.25 && y < h * 0.75;
      const [r, g, b] = isCenter ? center : border;
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return data;
}

describe('issue #51 — dominant color algorithms', () => {
  it('supports all 5 selectable algorithms and returns valid hex colors', () => {
    const data = makeBorderVsCenterImage(12, 18, [20, 60, 180], [220, 50, 40]);
    for (const opt of DOMINANT_COLOR_ALGORITHMS) {
      const res = computeDominantColorFromPixels(data, opt.value, 12, 18);
      expect(res).not.toBeNull();
      expect(res!.hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('weights perimeter pixels heavily in edge mode vs center-saturated image', () => {
    // Blue border, bright red center
    const data = makeBorderVsCenterImage(12, 18, [20, 80, 210], [220, 40, 40]);
    const edgeColor = computeDominantColorFromPixels(data, 'edge', 12, 18)!;
    // Edge mode must stay strongly blue (b > r)
    expect(edgeColor.b).toBeGreaterThan(edgeColor.r);
  });

  it('isolates a real cluster color in kmeans instead of muddying complementary hues', () => {
    // 60% vivid crimson + 40% cyan -> average is muted gray-brown, kmeans picks crisp crimson or cyan
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = i < 60 ? [210, 25, 45] : [20, 195, 210];
      data[i * 4] = r;
      data[i * 4 + 1] = g;
      data[i * 4 + 2] = b;
      data[i * 4 + 3] = 255;
    }
    const balanced = computeDominantColorFromPixels(data, 'balanced', w, h)!;
    const kmeans = computeDominantColorFromPixels(data, 'kmeans', w, h)!;
    expect(kmeans.s).toBeGreaterThan(balanced.s);
    expect(kmeans.s).toBeGreaterThan(0.6);
  });

  it('keys dominantColorCache independently per algorithm', () => {
    clearDominantColorCache();
    const url = 'https://image.tmdb.org/t/p/w185/sample.jpg?cors=1';
    const cBal = { r: 100, g: 100, b: 100, h: 0, s: 0, l: 0.39, hex: '#646464' };
    const cKm = { r: 180, g: 30, b: 40, h: 356, s: 0.71, l: 0.41, hex: '#b41e28' };

    setCachedDominantColor(url, cBal, 'balanced');
    setCachedDominantColor(url, cKm, 'kmeans');

    expect(getCachedDominantColor(url, 'balanced')?.hex).toBe('#646464');
    expect(getCachedDominantColor(url, 'kmeans')?.hex).toBe('#b41e28');
    expect(getCachedDominantColor(url, 'edge')).toBeUndefined();
  });

  it('validates optional ambientAlgorithm in project schema while preserving backwards compatibility', () => {
    const base = createDefaultProject('Test');
    const parsedLegacy = parseProjectJson(base);
    expect(parsedLegacy.ok).toBe(true);

    base.globalStyle.background.ambientAlgorithm = 'kmeans';
    const parsedKmeans = parseProjectJson(base);
    expect(parsedKmeans.ok).toBe(true);
    if (parsedKmeans.ok) {
      expect(parsedKmeans.project.globalStyle.background.ambientAlgorithm).toBe('kmeans');
    }

    const invalid = structuredClone(base) as unknown as {
      globalStyle: { background: { ambientAlgorithm: string } };
    };
    invalid.globalStyle.background.ambientAlgorithm = 'unknown-algo';
    const parsedInvalid = parseProjectJson(invalid);
    expect(parsedInvalid.ok).toBe(false);
  });
});
