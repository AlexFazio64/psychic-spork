import { describe, expect, it } from 'vitest';
import { getImageIdentityKey, getReusableSlotImages } from '../domain/images.ts';
import {
  createDefaultSlotFilter,
  filterSlots,
  isSlotFilterActive,
  slotHasAnyOverride,
} from '../domain/slotFilter.ts';
import { createEmptySlot, type SlotItem } from '../domain/types.ts';

function makeSlot(overrides: Partial<SlotItem> & { slotId: string }): SlotItem {
  return {
    ...createEmptySlot(overrides.rawQuery ?? '', overrides.status ?? 'confirmed'),
    ...overrides,
  };
}

describe('getReusableSlotImages (#16)', () => {
  it('deduplicates images by identity key and excludes the requested slot', () => {
    const items: SlotItem[] = [
      makeSlot({
        slotId: 's1',
        rawQuery: 'Dune',
        image: {
          kind: 'tmdb',
          category: 'poster',
          filePath: '/dune.jpg',
          url: 'https://image.tmdb.org/t/p/original/dune.jpg',
          width: 1000,
          height: 1500,
          aspectRatio: 2 / 3,
        },
      }),
      makeSlot({
        slotId: 's2',
        rawQuery: 'Dune dup',
        image: {
          kind: 'tmdb',
          category: 'poster',
          filePath: '/dune.jpg',
          url: 'https://image.tmdb.org/t/p/original/dune.jpg',
          width: 1000,
          height: 1500,
          aspectRatio: 2 / 3,
        },
      }),
      makeSlot({
        slotId: 's3',
        rawQuery: 'Local poster',
        image: {
          kind: 'local',
          category: 'poster',
          localAssetId: 'asset_1',
          localFileName: 'local.png',
          url: '',
          width: 800,
          height: 1200,
          aspectRatio: 2 / 3,
        },
      }),
      makeSlot({
        slotId: 's4',
        rawQuery: 'Empty placeholder',
        status: 'placeholder',
        image: null,
      }),
    ];

    const reusable = getReusableSlotImages(items, 's1');
    // s1 is excluded, s2 has /dune.jpg so /dune.jpg is still available, s3 has local:asset_1
    expect(reusable).toHaveLength(2);
    expect(reusable[0]?.key).toBe('tmdb:/dune.jpg');
    expect(reusable[1]?.key).toBe('local:asset_1');
  });

  it('builds consistent identity keys for tmdb, local and remote images', () => {
    expect(
      getImageIdentityKey({
        kind: 'tmdb',
        category: 'poster',
        filePath: '/a.jpg',
        url: 'https://example.com/a.jpg',
        width: 100,
        height: 150,
        aspectRatio: 2 / 3,
      }),
    ).toBe('tmdb:/a.jpg');
    expect(
      getImageIdentityKey({
        kind: 'local',
        category: 'poster',
        localAssetId: 'id_42',
        url: '',
        width: 100,
        height: 150,
        aspectRatio: 2 / 3,
      }),
    ).toBe('local:id_42');
    expect(
      getImageIdentityKey({
        kind: 'remote',
        category: 'poster',
        url: 'https://cdn.example.com/p.jpg',
        width: 100,
        height: 150,
        aspectRatio: 2 / 3,
      }),
    ).toBe('remote:https://cdn.example.com/p.jpg');
    expect(getImageIdentityKey(null)).toBeNull();
  });
});

describe('slotFilter (#17)', () => {
  const sampleItems: SlotItem[] = [
    makeSlot({
      slotId: 's1',
      status: 'confirmed',
      rawQuery: 'Dune',
      tmdb: {
        id: 1,
        title: 'Dune',
        originalTitle: 'Dune',
        releaseYear: 2021,
        originalLanguage: 'en',
      },
      image: {
        kind: 'tmdb',
        category: 'poster',
        filePath: '/dune.jpg',
        url: 'https://example.com/dune.jpg',
        width: 1000,
        height: 1500,
        aspectRatio: 2 / 3,
      },
    }),
    makeSlot({
      slotId: 's2',
      status: 'placeholder',
      rawQuery: 'Placeholder slot',
      styleOverride: { opacity: 0.7 },
      image: null,
    }),
    makeSlot({
      slotId: 's3',
      status: 'manual',
      rawQuery: 'Custom Local',
      customCss: 'filter: grayscale(1);',
      image: {
        kind: 'local',
        category: 'poster',
        localAssetId: 'asset_9',
        localFileName: 'oldboy.png',
        url: '',
        width: 800,
        height: 1200,
        aspectRatio: 2 / 3,
      },
    }),
  ];

  it('detects whether a filter is active', () => {
    const def = createDefaultSlotFilter();
    expect(isSlotFilterActive(def)).toBe(false);
    expect(isSlotFilterActive({ ...def, query: 'dune' })).toBe(true);
    expect(isSlotFilterActive({ ...def, status: 'placeholder' })).toBe(true);
    expect(isSlotFilterActive({ ...def, override: 'with_override' })).toBe(true);
    expect(isSlotFilterActive({ ...def, imageKind: 'local' })).toBe(true);
  });

  it('filters by text query, status, override, and imageKind while preserving originalIndex', () => {
    const byQuery = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      query: '2021',
    });
    expect(byQuery.map((e) => [e.slot.slotId, e.originalIndex])).toEqual([['s1', 0]]);

    const byIndex = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      query: '#3',
    });
    expect(byIndex.map((e) => [e.slot.slotId, e.originalIndex])).toEqual([['s3', 2]]);

    const byStatus = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      status: 'placeholder',
    });
    expect(byStatus.map((e) => e.slot.slotId)).toEqual(['s2']);

    const byOverride = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      override: 'with_override',
    });
    expect(byOverride.map((e) => e.slot.slotId)).toEqual(['s2', 's3']);
    expect(slotHasAnyOverride(sampleItems[0]!)).toBe(false);
    expect(slotHasAnyOverride(sampleItems[1]!)).toBe(true);
    expect(slotHasAnyOverride(sampleItems[2]!)).toBe(true);

    const byMissingImage = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      imageKind: 'missing',
    });
    expect(byMissingImage.map((e) => e.slot.slotId)).toEqual(['s2']);

    const byLocalImage = filterSlots(sampleItems, {
      ...createDefaultSlotFilter(),
      imageKind: 'local',
    });
    expect(byLocalImage.map((e) => e.slot.slotId)).toEqual(['s3']);
  });
});
