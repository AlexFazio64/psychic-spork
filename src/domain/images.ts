import type { ImageCategory, TmdbImageCandidate } from './types.ts';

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
