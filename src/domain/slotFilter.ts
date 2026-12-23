import { hasStyleOverride } from './styles.ts';
import type { SlotItem, SlotStatus } from './types.ts';

export type SlotStatusFilter = 'all' | SlotStatus;
export type SlotOverrideFilter = 'all' | 'with_override' | 'without_override';
export type SlotImageFilter = 'all' | 'tmdb' | 'local' | 'remote' | 'missing';

export interface SlotFilterOptions {
  query: string;
  status: SlotStatusFilter;
  override: SlotOverrideFilter;
  imageKind: SlotImageFilter;
}

export interface FilteredSlotEntry {
  slot: SlotItem;
  originalIndex: number;
}

export function createDefaultSlotFilter(): SlotFilterOptions {
  return {
    query: '',
    status: 'all',
    override: 'all',
    imageKind: 'all',
  };
}

export function isSlotFilterActive(filter: SlotFilterOptions): boolean {
  return (
    filter.query.trim().length > 0 ||
    filter.status !== 'all' ||
    filter.override !== 'all' ||
    filter.imageKind !== 'all'
  );
}

export function slotHasAnyOverride(slot: SlotItem): boolean {
  return hasStyleOverride(slot.styleOverride) || slot.customCss.trim().length > 0;
}

export function filterSlots(items: SlotItem[], filter: SlotFilterOptions): FilteredSlotEntry[] {
  const normalizedQuery = filter.query.trim().toLowerCase();
  const out: FilteredSlotEntry[] = [];

  for (let i = 0; i < items.length; i++) {
    const slot = items[i]!;

    if (filter.status !== 'all' && slot.status !== filter.status) {
      continue;
    }

    if (filter.override !== 'all') {
      const hasOverride = slotHasAnyOverride(slot);
      if (filter.override === 'with_override' && !hasOverride) continue;
      if (filter.override === 'without_override' && hasOverride) continue;
    }

    if (filter.imageKind !== 'all') {
      if (filter.imageKind === 'missing') {
        if (slot.image !== null) continue;
      } else if (slot.image?.kind !== filter.imageKind) {
        continue;
      }
    }

    if (normalizedQuery) {
      const indexLabel = `#${i + 1}`;
      const rawIndex = String(i + 1);
      const haystack = [
        slot.tmdb?.title,
        slot.tmdb?.originalTitle,
        slot.tmdb?.releaseYear ? String(slot.tmdb.releaseYear) : '',
        slot.rawQuery,
        slot.image?.localFileName,
        slot.styleOverride.captionText,
        indexLabel,
        rawIndex,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(normalizedQuery)) {
        continue;
      }
    }

    out.push({ slot, originalIndex: i });
  }

  return out;
}
