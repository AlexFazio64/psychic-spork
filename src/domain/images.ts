import type { ImageCategory, ImageSource, SlotItem, TmdbImageCandidate } from './types.ts';

export function classifyAspectRatio(aspectRatio: number): ImageCategory {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return 'other';
  if (aspectRatio >= 0.55 && aspectRatio <= 0.82) return 'poster';
  if (aspectRatio >= 1.5 && aspectRatio <= 2.05) return 'backdrop';
  if (aspectRatio >= 0.85 && aspectRatio <= 1.15) return 'square';
  return 'other';
}

const KNOWN_RATIOS: Array<{ ratio: number; label: string }> = [
  { ratio: 2 / 3, label: '2:3' },
  { ratio: 4 / 5, label: '4:5' },
  { ratio: 3 / 4, label: '3:4' },
  { ratio: 1, label: '1:1' },
  { ratio: 4 / 3, label: '4:3' },
  { ratio: 3 / 2, label: '3:2' },
  { ratio: 16 / 10, label: '16:10' },
  { ratio: 16 / 9, label: '16:9' },
  { ratio: 21 / 9, label: '21:9' },
  { ratio: 9 / 16, label: '9:16' },
];

export function formatAspectRatioLabel(width: number, height: number): string {
  if (!width || !height || width <= 0 || height <= 0) return 'n/d';
  const ar = width / height;
  let closest = KNOWN_RATIOS[0]!;
  let minDiff = Math.abs(ar - closest.ratio);

  for (const known of KNOWN_RATIOS) {
    const diff = Math.abs(ar - known.ratio);
    if (diff < minDiff) {
      minDiff = diff;
      closest = known;
    }
  }

  if (minDiff <= 0.045) return closest.label;
  return ar.toFixed(2);
}

export interface ImageFilterOptions {
  category: 'all' | ImageCategory;
  language: string; // 'all' | 'null' | 'it' | 'en' | ...
  textlessOnly: boolean;
  sortBy: 'resolution' | 'votes' | 'language';
  preferredLanguage?: string;
}

export function filterAndSortImages(
  images: TmdbImageCandidate[],
  options: ImageFilterOptions,
): TmdbImageCandidate[] {
  const prefLang = (options.preferredLanguage ?? 'it').slice(0, 2).toLowerCase();

  const filtered = images.filter((img) => {
    if (options.category !== 'all' && img.category !== options.category) return false;
    if (options.textlessOnly && !img.isTextless) return false;
    if (options.language !== 'all') {
      if (options.language === 'null') {
        if (img.language !== null) return false;
      } else if ((img.language ?? '').toLowerCase() !== options.language.toLowerCase()) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (options.sortBy === 'resolution') {
      const areaDiff = b.width * b.height - a.width * a.height;
      if (areaDiff !== 0) return areaDiff;
      return b.voteAverage - a.voteAverage;
    }
    if (options.sortBy === 'votes') {
      if (b.voteAverage !== a.voteAverage) return b.voteAverage - a.voteAverage;
      return b.voteCount - a.voteCount;
    }
    // sortBy === 'language'
    const rankLang = (lang: string | null) => {
      if (lang === prefLang) return 0;
      if (lang === null) return 1;
      if (lang === 'en') return 2;
      return 3;
    };
    const rDiff = rankLang(a.language) - rankLang(b.language);
    if (rDiff !== 0) return rDiff;
    return b.width * b.height - a.width * a.height;
  });

  return sorted;
}

export function getAvailableImageLanguages(images: TmdbImageCandidate[]): string[] {
  const set = new Set<string>();
  for (const img of images) {
    if (img.language) set.add(img.language.toLowerCase());
  }
  return Array.from(set).sort();
}

export interface ReusableCoverOption {
  key: string;
  label: string;
  sourceSlotId: string;
  sourceIndex: number;
  image: ImageSource;
}

export function getImageIdentityKey(image: ImageSource | null | undefined): string | null {
  if (!image) return null;
  if (image.kind === 'tmdb' && image.filePath) {
    return `tmdb:${image.filePath}`;
  }
  if (image.kind === 'local' && image.localAssetId) {
    return `local:${image.localAssetId}`;
  }
  if (image.url) {
    return `remote:${image.url}`;
  }
  return null;
}

/**
 * Estrae l'elenco deduplicato delle copertine già disponibili nel progetto,
 * utilizzabili come immagine placeholder per lo slot selezionato.
 */
export function getReusableSlotImages(
  items: SlotItem[],
  excludeSlotId?: string,
): ReusableCoverOption[] {
  const seen = new Set<string>();
  const out: ReusableCoverOption[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (!item.image) continue;
    const key = getImageIdentityKey(item.image);
    if (!key || seen.has(key)) continue;
    if (excludeSlotId && item.slotId === excludeSlotId) {
      // Se lo slot selezionato è l'unico ad avere questa immagine, includiamola comunque
      // solo se non viene esclusa; qui controlliamo se un altro slot ce l'ha già.
      continue;
    }
    seen.add(key);
    out.push({
      key,
      label:
        item.tmdb?.title ||
        item.rawQuery ||
        item.image.localFileName ||
        `Slot #${i + 1}`,
      sourceSlotId: item.slotId,
      sourceIndex: i,
      image: { ...item.image },
    });
  }

  return out;
}

export type TmdbPreviewSize = 'w185' | 'w342' | 'w500' | 'w780' | 'original';

export const TMDB_SIZE_RANK: Record<TmdbPreviewSize, number> = {
  w185: 1,
  w342: 2,
  w500: 3,
  w780: 4,
  original: 5,
};

/**
 * Seleziona la taglia TMDB semplificata (senza gradino intermedio w500):
 * - griglie piccole/normali o slot grandi usano direttamente w780 per evitare download multipli;
 * - griglie dense usano w185/w342 in panoramica e passano a w780 (o original) allo zoom-in.
 * L'export PNG continua a usare sempre 'original' separatamente.
 */
export function selectPreviewTmdbSize(
  slotWidthPx: number,
  previewQuality: 'balanced' | 'original',
  devicePixelRatio = 1,
  options?: { effectiveScale?: number; totalSlots?: number },
): TmdbPreviewSize {
  const dpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? Math.min(2, devicePixelRatio) : 1;

  if (!options) {
    if (previewQuality === 'original') return 'original';
    const targetPx = Math.max(0, slotWidthPx) * dpr;
    if (targetPx <= 185) return 'w185';
    if (targetPx <= 342) return 'w342';
    return 'w780';
  }

  const scale = Math.max(0.05, options.effectiveScale ?? 1);
  const totalSlots = options.totalSlots ?? 1;
  const targetPx = Math.max(0, slotWidthPx) * scale * dpr;

  if (previewQuality === 'original') {
    if (totalSlots >= 24 && targetPx <= 342) return 'w342';
    if (totalSlots >= 24 && targetPx <= 780) return 'w780';
    return 'original';
  }

  if (totalSlots <= 25) return 'w780';
  if (targetPx <= 185) return 'w185';
  if (targetPx <= 342) return 'w342';
  return 'w780';
}

