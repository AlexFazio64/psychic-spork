import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildTmdbImageUrl,
  ensureCorsImageUrl,
  toNoCorsFallbackUrl,
} from '../api/tmdb.ts';
import { SafeThumbImage } from '../components/SafeThumbImage.tsx';
import {
  clearDominantColorCache,
  getCachedDominantColor,
  setCachedDominantColor,
} from '../domain/colorSort.ts';
import { decodeImageBitmapOffThread } from '../workers/imageWorkerClient.ts';

describe('Issue #46 — TMDB CORS HTTP cache isolation & resilience', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearDominantColorCache();
  });

  it('isolates TMDB CORS URLs (?cors=1) from display-only no-CORS fallback URLs (?nocors=1)', () => {
    const built = buildTmdbImageUrl('/aaidKTUHvTuOYJdYwAN2kYFsU7o.jpg', 'w342');
    expect(built).toBe('https://image.tmdb.org/t/p/w342/aaidKTUHvTuOYJdYwAN2kYFsU7o.jpg?cors=1');

    // Legacy imported JSON URL without query params is upgraded to ?cors=1
    const legacy = 'https://image.tmdb.org/t/p/w780/4asJAxshXzQriox6tnIoEnWN1nu.jpg';
    const upgraded = ensureCorsImageUrl(legacy);
    expect(upgraded).toBe(
      'https://image.tmdb.org/t/p/w780/4asJAxshXzQriox6tnIoEnWN1nu.jpg?cors=1',
    );

    // No-CORS fallback strictly strips cors=1 and uses nocors=1 so cache entries never collide
    const noCors = toNoCorsFallbackUrl(built);
    expect(noCors).toBe(
      'https://image.tmdb.org/t/p/w342/aaidKTUHvTuOYJdYwAN2kYFsU7o.jpg?nocors=1',
    );
    expect(noCors).not.toBe(built);

    // Re-ensuring CORS strips nocors=1 and restores cors=1
    expect(ensureCorsImageUrl(noCors)).toBe(built);
  });

  it('steps SafeThumbImage through CORS primary -> CORS fallback -> disjoint ?nocors=1 -> clean icon', () => {
    const { container } = render(
      <SafeThumbImage
        src="https://image.tmdb.org/t/p/w342/rBoZ8cuZbWgGV2YYKxdSO7cEN2E.jpg"
        fallbackSrc="https://image.tmdb.org/t/p/w780/rBoZ8cuZbWgGV2YYKxdSO7cEN2E.jpg"
        alt="Obsession"
      />,
    );

    let img = container.querySelector('img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/w342/rBoZ8cuZbWgGV2YYKxdSO7cEN2E.jpg?cors=1',
    );
    expect(img?.getAttribute('crossorigin')).toBe('anonymous');

    // Stage 1: CORS fallback (w780?cors=1)
    fireEvent.error(img!);
    img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/w780/rBoZ8cuZbWgGV2YYKxdSO7cEN2E.jpg?cors=1',
    );
    expect(img?.getAttribute('crossorigin')).toBe('anonymous');

    // Stage 2: disjoint ?nocors=1 without crossOrigin attribute
    fireEvent.error(img!);
    img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/w342/rBoZ8cuZbWgGV2YYKxdSO7cEN2E.jpg?nocors=1',
    );
    expect(img?.getAttribute('crossorigin')).toBeNull();

    // Stage 3: clean SVG icon instead of broken <img> alt overflow
    fireEvent.error(img!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('never caches null failures in dominantColorCache so transient errors can retry', () => {
    const url = 'https://image.tmdb.org/t/p/w185/aaidKTUHvTuOYJdYwAN2kYFsU7o.jpg?cors=1';
    setCachedDominantColor(url, null);
    expect(getCachedDominantColor(url)).toBeUndefined();

    setCachedDominantColor(url, { r: 120, g: 160, b: 80, h: 90, s: 0.4, l: 0.47, hex: '#78a050' });
    expect(getCachedDominantColor(url)?.hex).toBe('#78a050');

    clearDominantColorCache();
    expect(getCachedDominantColor(url)).toBeUndefined();
  });

  it('retries CORS fetch with cache: reload when a stale cache entry throws TypeError', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fakeBlob = new Blob(['ok'], { type: 'image/jpeg' });
    const fakeBitmap = { width: 185, height: 278, close: vi.fn() } as unknown as ImageBitmap;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, init });
        if (calls.length === 1) {
          throw new TypeError('Failed to fetch (stale non-CORS cache)');
        }
        return {
          ok: true,
          status: 200,
          blob: async () => fakeBlob,
        } as Response;
      }),
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => fakeBitmap),
    );

    const decoded = await decodeImageBitmapOffThread(
      'https://image.tmdb.org/t/p/w185/4asJAxshXzQriox6tnIoEnWN1nu.jpg',
      { useCrossOrigin: true },
    );

    expect(decoded).not.toBeNull();
    expect(decoded?.width).toBe(185);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe(
      'https://image.tmdb.org/t/p/w185/4asJAxshXzQriox6tnIoEnWN1nu.jpg?cors=1',
    );
    expect(calls[0]?.init?.mode).toBe('cors');
    expect(calls[1]?.init?.cache).toBe('reload');
    expect(calls[1]?.init?.mode).toBe('cors');
  });
});
