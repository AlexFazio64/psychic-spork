import type { SlotItem } from './types.ts';

export type SlotSortKey =
  | 'release-year'
  | 'title'
  | 'original-title'
  | 'runtime'
  | 'dominant-color';

export type SlotSortDirection = 'asc' | 'desc';

function getDisplayTitle(slot: SlotItem): string {
  return (slot.tmdb?.title || slot.rawQuery || slot.image?.localFileName || '').trim();
}

function getOriginalTitle(slot: SlotItem): string {
  return (
    slot.tmdb?.originalTitle ||
    slot.tmdb?.title ||
    slot.rawQuery ||
    slot.image?.localFileName ||
    ''
  ).trim();
}

function compareNullableNumber(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: SlotSortDirection,
): number {
  const aValid = typeof a === 'number' && Number.isFinite(a);
  const bValid = typeof b === 'number' && Number.isFinite(b);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1; // elementi senza valore sempre in fondo
  if (!bValid) return -1;
  return direction === 'asc' ? a - b : b - a;
}

export function sortSlots(
  items: SlotItem[],
  key: SlotSortKey,
  direction: SlotSortDirection,
  colorScores?: Record<string, number | null>,
): SlotItem[] {
  const sorted = [...items];
  const dir = direction === 'asc' ? 1 : -1;

  sorted.sort((a, b) => {
    let cmp = 0;

    if (key === 'release-year') {
      cmp = compareNullableNumber(a.tmdb?.releaseYear, b.tmdb?.releaseYear, direction);
    } else if (key === 'runtime') {
      cmp = compareNullableNumber(a.tmdb?.runtime, b.tmdb?.runtime, direction);
    } else if (key === 'title') {
      cmp = getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'it', {
        sensitivity: 'base',
        numeric: true,
      }) * dir;
    } else if (key === 'original-title') {
      cmp = getOriginalTitle(a).localeCompare(getOriginalTitle(b), 'it', {
        sensitivity: 'base',
        numeric: true,
      }) * dir;
    } else if (key === 'dominant-color') {
      const scoreA = colorScores?.[a.slotId] ?? null;
      const scoreB = colorScores?.[b.slotId] ?? null;
      cmp = compareNullableNumber(scoreA, scoreB, direction);
    }

    if (cmp !== 0) return cmp;
    return getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'it', {
      sensitivity: 'base',
      numeric: true,
    });
  });

  return sorted;
}
