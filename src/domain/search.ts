import type { TmdbSearchCandidate } from './types.ts';

export interface ParsedMovieQuery {
  raw: string;
  title: string;
  year: number | null;
}

export interface RawTmdbMovieResult {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  original_language?: string;
  overview?: string;
  popularity?: number;
  vote_average?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
}

/**
 * Estrae eventuale anno finale da query libere come:
 * "Dune (2021)", "Oldboy 2003", "Matrix [1999]"
 * preservando titoli che iniziano con un anno come "2001: A Space Odyssey".
 */
export function parseMovieQuery(raw: string): ParsedMovieQuery {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { raw: trimmed, title: '', year: null };
  }

  const bracketed = trimmed.match(/^(.+?)\s*[([](18\d{2}|19\d{2}|20\d{2})[)\]]\s*$/);
  if (bracketed && bracketed[1] && bracketed[2]) {
    return {
      raw: trimmed,
      title: bracketed[1].trim(),
      year: Number(bracketed[2]),
    };
  }

  const trailingYear = trimmed.match(/^(.+?)\s+(18\d{2}|19\d{2}|20\d{2})$/);
  if (trailingYear && trailingYear[1] && trailingYear[2]) {
    return {
      raw: trimmed,
      title: trailingYear[1].trim(),
      year: Number(trailingYear[2]),
    };
  }

  return { raw: trimmed, title: trimmed, year: null };
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(value: string): Map<string, number> {
  const clean = value.replace(/\s+/g, '');
  const map = new Map<string, number>();
  if (clean.length < 2) {
    if (clean.length === 1) map.set(clean, 1);
    return map;
  }
  for (let i = 0; i < clean.length - 1; i++) {
    const gram = clean.slice(i, i + 2);
    map.set(gram, (map.get(gram) ?? 0) + 1);
  }
  return map;
}

export function diceSimilarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const gramsA = getBigrams(na);
  const gramsB = getBigrams(nb);
  let totalA = 0;
  let totalB = 0;
  let intersection = 0;

  for (const count of gramsA.values()) totalA += count;
  for (const count of gramsB.values()) totalB += count;

  for (const [gram, countA] of gramsA.entries()) {
    const countB = gramsB.get(gram) ?? 0;
    intersection += Math.min(countA, countB);
  }

  return totalA + totalB === 0 ? 0 : (2 * intersection) / (totalA + totalB);
}

function computeTitleScore(queryNorm: string, candidateTitle: string): number {
  const titleNorm = normalizeText(candidateTitle);
  if (!queryNorm || !titleNorm) return 0;
  if (titleNorm === queryNorm) return 100;
  if (titleNorm.startsWith(queryNorm)) return 86;

  const queryTokens = queryNorm.split(' ').filter(Boolean);
  const titleTokens = new Set(titleNorm.split(' ').filter(Boolean));
  const matchedTokens = queryTokens.filter((t) => titleTokens.has(t)).length;
  const tokenRatio = queryTokens.length > 0 ? matchedTokens / queryTokens.length : 0;

  const dice = diceSimilarity(queryNorm, titleNorm);
  const substringBonus = titleNorm.includes(queryNorm) ? 14 : 0;

  return Math.min(95, dice * 60 + tokenRatio * 28 + substringBonus);
}

function extractReleaseYear(releaseDate?: string): number | null {
  if (!releaseDate) return null;
  const match = releaseDate.match(/^(\d{4})/);
  return match && match[1] ? Number(match[1]) : null;
}

/**
 * Unisce risultati primari (es. it-IT) e secondari (es. en-US / lingua originale),
 * deduplica per TMDB ID e ordina per somiglianza + anno + popolarità.
 */
export function mergeAndRankTmdbResults(
  rawQuery: string,
  primaryResults: RawTmdbMovieResult[],
  secondaryResults: RawTmdbMovieResult[],
): TmdbSearchCandidate[] {
  const parsed = parseMovieQuery(rawQuery);
  const queryNorm = normalizeText(parsed.title || rawQuery);
  const merged = new Map<number, TmdbSearchCandidate>();

  const upsert = (item: RawTmdbMovieResult, source: 'primary' | 'secondary') => {
    const existing = merged.get(item.id);
    const localizedTitle = item.title?.trim() || item.original_title?.trim() || '';
    const originalTitle = item.original_title?.trim() || localizedTitle;
    const releaseDate = item.release_date ?? '';
    const releaseYear = extractReleaseYear(releaseDate);

    if (!existing) {
      merged.set(item.id, {
        id: item.id,
        title: localizedTitle,
        originalTitle,
        releaseDate,
        releaseYear,
        originalLanguage: item.original_language ?? 'en',
        overview: item.overview ?? '',
        popularity: item.popularity ?? 0,
        voteAverage: item.vote_average ?? 0,
        posterPath: item.poster_path ?? null,
        backdropPath: item.backdrop_path ?? null,
        matchScore: 0,
        matchedIn: [source],
      });
      return;
    }

    if (!existing.matchedIn.includes(source)) {
      existing.matchedIn.push(source);
    }

    if (source === 'primary' && localizedTitle) {
      existing.title = localizedTitle;
    }
    if (!existing.originalTitle && originalTitle) {
      existing.originalTitle = originalTitle;
    }
    if (!existing.overview && item.overview) {
      existing.overview = item.overview;
    }
    if (!existing.posterPath && item.poster_path) {
      existing.posterPath = item.poster_path;
    }
    if (!existing.backdropPath && item.backdrop_path) {
      existing.backdropPath = item.backdrop_path;
    }
    if ((item.popularity ?? 0) > existing.popularity) {
      existing.popularity = item.popularity ?? existing.popularity;
    }
    if (!existing.releaseDate && releaseDate) {
      existing.releaseDate = releaseDate;
      existing.releaseYear = releaseYear;
    }
  };

  for (const item of primaryResults) {
    if (typeof item.id === 'number') upsert(item, 'primary');
  }
  for (const item of secondaryResults) {
    if (typeof item.id === 'number') upsert(item, 'secondary');
  }

  const ranked = Array.from(merged.values()).map((candidate) => {
    const scoreLocalized = computeTitleScore(queryNorm, candidate.title);
    const scoreOriginal = computeTitleScore(queryNorm, candidate.originalTitle);
    let score = Math.max(scoreLocalized, scoreOriginal);

    if (parsed.year !== null && candidate.releaseYear !== null) {
      if (candidate.releaseYear === parsed.year) {
        score += 24;
      } else if (Math.abs(candidate.releaseYear - parsed.year) === 1) {
        score += 6;
      } else {
        score -= 12;
      }
    }

    // Bonus leggero se presente in entrambe le ricerche e popolarità come tie-breaker
    if (candidate.matchedIn.length > 1) {
      score += 4;
    }
    score += Math.min(10, Math.log10(Math.max(1, candidate.popularity) + 1) * 4);

    if (candidate.posterPath) {
      score += 2;
    }

    return { ...candidate, matchScore: Math.round(score * 10) / 10 };
  });

  ranked.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return b.popularity - a.popularity;
  });

  return ranked;
}
