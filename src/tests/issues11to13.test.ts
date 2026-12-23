import { describe, expect, it } from 'vitest';
import { hslToSortScore, rgbToHsl } from '../domain/colorSort.ts';
import { computeLastRowOffsetPx } from '../domain/layout.ts';
import { shuffleSlots } from '../domain/reorder.ts';
import { parseProjectJson } from '../domain/schema.ts';
import { sortSlots } from '../domain/sortSlots.ts';
import { createDefaultProject, createEmptySlot, type SlotItem } from '../domain/types.ts';

function makeSlot(overrides: Partial<SlotItem> & { slotId: string }): SlotItem {
  return {
    ...createEmptySlot(overrides.rawQuery ?? '', overrides.status ?? 'confirmed'),
    ...overrides,
  };
}

describe('shuffleSlots (#11)', () => {
  it('permutes items deterministically with injected rng without mutating source', () => {
    const items = ['a', 'b', 'c', 'd'];
    const seq = [0.1, 0.7, 0.2];
    let idx = 0;
    const shuffled = shuffleSlots(items, () => seq[idx++ % seq.length]!);

    expect(shuffled).toHaveLength(4);
    expect([...shuffled].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(items).toEqual(['a', 'b', 'c', 'd']);
    expect(shuffled).not.toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('sortSlots & colorSort (#12)', () => {
  const sample: SlotItem[] = [
    makeSlot({
      slotId: 's1',
      rawQuery: 'Zorro',
      tmdb: {
        id: 1,
        title: 'Zorro',
        originalTitle: 'The Mask of Zorro',
        releaseYear: 1998,
        originalLanguage: 'en',
        runtime: 136,
      },
    }),
    makeSlot({
      slotId: 's2',
      rawQuery: 'Amelie',
      tmdb: {
        id: 2,
        title: 'Amelie',
        originalTitle: 'Le Fabuleux Destin',
        releaseYear: 2001,
        originalLanguage: 'fr',
        runtime: 122,
      },
    }),
    makeSlot({
      slotId: 's3',
      rawQuery: 'No Metadata',
      tmdb: null,
    }),
    makeSlot({
      slotId: 's4',
      rawQuery: 'Blade Runner',
      tmdb: {
        id: 4,
        title: 'Blade Runner',
        originalTitle: 'Blade Runner',
        releaseYear: 1982,
        originalLanguage: 'en',
        runtime: 117,
      },
    }),
  ];

  it('sorts by release year asc/desc with missing years at the end', () => {
    expect(sortSlots(sample, 'release-year', 'asc').map((s) => s.slotId)).toEqual([
      's4',
      's1',
      's2',
      's3',
    ]);
    expect(sortSlots(sample, 'release-year', 'desc').map((s) => s.slotId)).toEqual([
      's2',
      's1',
      's4',
      's3',
    ]);
  });

  it('sorts alphabetically by displayed title and original title', () => {
    expect(sortSlots(sample, 'title', 'asc').map((s) => s.slotId)).toEqual([
      's2',
      's4',
      's3',
      's1',
    ]);
    expect(sortSlots(sample, 'original-title', 'asc').map((s) => s.slotId)).toEqual([
      's4',
      's2',
      's3',
      's1',
    ]);
  });

  it('sorts by runtime with missing runtimes at the end', () => {
    expect(sortSlots(sample, 'runtime', 'asc').map((s) => s.slotId)).toEqual([
      's4',
      's2',
      's1',
      's3',
    ]);
    expect(sortSlots(sample, 'runtime', 'desc').map((s) => s.slotId)).toEqual([
      's1',
      's2',
      's4',
      's3',
    ]);
  });

  it('sorts by dominant color score and groups grays after saturated colors', () => {
    const red = rgbToHsl(255, 0, 0);
    const blue = rgbToHsl(0, 0, 255);
    const gray = rgbToHsl(128, 128, 128);

    expect(hslToSortScore(red)).toBeLessThan(hslToSortScore(blue));
    expect(hslToSortScore(blue)).toBeLessThan(hslToSortScore(gray));

    const scores: Record<string, number | null> = {
      s1: hslToSortScore(blue),
      s2: hslToSortScore(red),
      s3: null,
      s4: hslToSortScore(gray),
    };
    expect(sortSlots(sample, 'dominant-color', 'asc', scores).map((s) => s.slotId)).toEqual([
      's2',
      's1',
      's4',
      's3',
    ]);
  });
});

describe('computeLastRowOffsetPx & schema (#13)', () => {
  it('computes exact offsets for incomplete last rows', () => {
    expect(computeLastRowOffsetPx(9, 4, 100, 10, 'start')).toEqual({
      lastRowStartIndex: 9,
      offsetPx: 0,
    });
    expect(computeLastRowOffsetPx(9, 4, 100, 10, 'center')).toEqual({
      lastRowStartIndex: 8,
      offsetPx: (3 * 110) / 2,
    });
    expect(computeLastRowOffsetPx(9, 4, 100, 10, 'end')).toEqual({
      lastRowStartIndex: 8,
      offsetPx: 3 * 110,
    });
    // Full row (exact multiple) has zero offset
    expect(computeLastRowOffsetPx(8, 4, 100, 10, 'center')).toEqual({
      lastRowStartIndex: 8,
      offsetPx: 0,
    });
  });

  it('defaults lastRowAlign to start for legacy projects without the field', () => {
    const project = createDefaultProject('Legacy');
    const legacyJson = JSON.parse(JSON.stringify(project));
    delete legacyJson.grid.lastRowAlign;
    const parsed = parseProjectJson(legacyJson);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.grid.lastRowAlign).toBe('start');
    }
  });
});
