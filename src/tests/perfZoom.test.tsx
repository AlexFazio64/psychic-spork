import { describe, expect, it } from 'vitest';
import { selectPreviewTmdbSize } from '../domain/images.ts';

describe('perfZoom (Phase A & B)', () => {
  it('selects simplified TMDB preview sizes based on slot width and DPR (no w500)', () => {
    expect(selectPreviewTmdbSize(107, 'balanced', 1)).toBe('w185');
    expect(selectPreviewTmdbSize(107, 'balanced', 2)).toBe('w342');
    expect(selectPreviewTmdbSize(220, 'balanced', 1)).toBe('w342');
    expect(selectPreviewTmdbSize(400, 'balanced', 1)).toBe('w780');
    expect(selectPreviewTmdbSize(600, 'balanced', 1)).toBe('w780');
    expect(selectPreviewTmdbSize(107, 'balanced', 4)).toBe('w342'); // DPR capped at 2
    expect(selectPreviewTmdbSize(107, 'original', 1)).toBe('original');
    expect(selectPreviewTmdbSize(600, 'original', 2)).toBe('original');
  });

  it('uses progressive LOD breakpoints on large grids', () => {
    expect(selectPreviewTmdbSize(400, 'original', 2, { effectiveScale: 0.3, totalSlots: 99 })).toBe(
      'w342',
    );
    expect(selectPreviewTmdbSize(400, 'original', 2, { effectiveScale: 0.7, totalSlots: 99 })).toBe(
      'w780',
    );
    expect(selectPreviewTmdbSize(400, 'original', 2, { effectiveScale: 1.5, totalSlots: 99 })).toBe(
      'original',
    );
    expect(selectPreviewTmdbSize(400, 'balanced', 1, { effectiveScale: 0.1, totalSlots: 12 })).toBe(
      'w780',
    );
  });
});
