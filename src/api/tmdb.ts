import { classifyAspectRatio, formatAspectRatioLabel } from '../domain/images.ts';
import {
  mergeAndRankTmdbResults,
  parseMovieQuery,
  type RawTmdbMovieResult,
} from '../domain/search.ts';
import type {
  AppSettings,
  TmdbImageCandidate,
  TmdbSearchCandidate,
} from '../domain/types.ts';
import { getApiCache, setApiCache } from '../storage/indexedDb.ts';
import { RateLimiter, sleep } from './rateLimiter.ts';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';
export const TMDB_API_SETTINGS_URL = 'https://www.themoviedb.org/settings/api';
export const TMDB_SIGNUP_URL = 'https://www.themoviedb.org/signup';

const limiter = new RateLimiter(3);

export class TmdbError extends Error {
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'TmdbError';
    this.status = status;
  }
}

export { ensureCorsImageUrl, toNoCorsFallbackUrl } from '../domain/corsUrl.ts';

export function buildTmdbImageUrl(
  filePath: string,
  size: 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original',
): string {
  const clean = filePath.startsWith('/') ? filePath : `/${filePath}`;
  return `${TMDB_IMAGE_BASE}/${size}${clean}?cors=1`;
}

function buildAuthRequest(
  path: string,
  params: Record<string, string>,
  settings: AppSettings,
): { url: string; headers: HeadersInit } {
  const key = settings.apiKey.trim();
  if (!key) {
    throw new TmdbError(
      'Chiave API TMDB non configurata. Inseriscila in Impostazioni → TMDB API.',
      401,
    );
  }

  const url = new URL(`${TMDB_API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== '') url.searchParams.set(k, v);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (settings.authType === 'v3_key') {
    url.searchParams.set('api_key', key);
  } else {
    headers.Authorization = `Bearer ${key}`;
  }

  return { url: url.toString(), headers };
}

async function fetchTmdbJson<T>(
  path: string,
  params: Record<string, string>,
  settings: AppSettings,
  options: { useCache?: boolean } = {},
): Promise<T> {
  const cacheKey = `${path}?${new URLSearchParams(params).toString()}`;
  const useCache = options.useCache !== false;

  if (useCache) {
    const cached = await getApiCache<T>(cacheKey);
    if (cached) return cached;
  }

  return limiter.enqueue(async () => {
    const { url, headers } = buildAuthRequest(path, params, settings);
    const maxAttempts = 3;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, { headers });
      } catch {
        if (attempt === maxAttempts - 1) {
          throw new TmdbError('Errore di rete durante la chiamata a TMDB.', 0);
        }
        await sleep(400 * (attempt + 1));
        continue;
      }

      if (response.status === 429 || response.status === 503) {
        if (attempt === maxAttempts - 1) {
          throw new TmdbError(
            'Limite richieste TMDB raggiunto (HTTP 429). Riprova tra qualche secondo.',
            response.status,
          );
        }
        const retryAfter = Number(response.headers.get('Retry-After'));
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(5000, retryAfter * 1000)
            : 600 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }

      if (response.status === 401) {
        throw new TmdbError(
          'Chiave o token TMDB non valido (HTTP 401). Verifica il tipo di autenticazione nelle impostazioni.',
          401,
        );
      }

      if (!response.ok) {
        throw new TmdbError(`Errore API TMDB (HTTP ${response.status}).`, response.status);
      }

      const data = (await response.json()) as T;
      if (useCache) {
        await setApiCache(cacheKey, data, settings.cacheTtlDays);
      }
      return data;
    }

    throw new TmdbError('Errore imprevisto nella chiamata a TMDB.', 0);
  });
}

export async function testTmdbConnection(
  settings: AppSettings,
): Promise<{ ok: true; baseUrl: string } | { ok: false; error: string }> {
  try {
    const data = await fetchTmdbJson<{ images?: { secure_base_url?: string } }>(
      '/configuration',
      {},
      settings,
      { useCache: false },
    );
    return { ok: true, baseUrl: data.images?.secure_base_url ?? TMDB_IMAGE_BASE };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Verifica connessione fallita.',
    };
  }
}

interface TmdbSearchResponse {
  results?: RawTmdbMovieResult[];
}

export async function searchMovies(
  rawQuery: string,
  settings: AppSettings,
): Promise<TmdbSearchCandidate[]> {
  const parsed = parseMovieQuery(rawQuery);
  const queryTitle = parsed.title || rawQuery.trim();
  if (!queryTitle) return [];

  const runPair = async (includeYear: boolean) => {
    const baseParams: Record<string, string> = {
      query: queryTitle,
      include_adult: 'false',
    };
    if (includeYear && parsed.year) {
      baseParams.year = String(parsed.year);
    }

    const primaryPromise = fetchTmdbJson<TmdbSearchResponse>(
      '/search/movie',
      { ...baseParams, language: settings.primaryLanguage || 'it-IT' },
      settings,
    );

    const sameLang =
      (settings.secondaryLanguage || '').toLowerCase() ===
      (settings.primaryLanguage || '').toLowerCase();

    const secondaryPromise = sameLang
      ? Promise.resolve<TmdbSearchResponse>({ results: [] })
      : fetchTmdbJson<TmdbSearchResponse>(
          '/search/movie',
          { ...baseParams, language: settings.secondaryLanguage || 'en-US' },
          settings,
        );

    const [primary, secondary] = await Promise.all([primaryPromise, secondaryPromise]);
    return {
      primary: primary.results ?? [],
      secondary: secondary.results ?? [],
    };
  };

  let { primary, secondary } = await runPair(Boolean(parsed.year));

  // Fallback senza filtro anno se troppo restrittivo
  if (parsed.year && primary.length === 0 && secondary.length === 0) {
    const retry = await runPair(false);
    primary = retry.primary;
    secondary = retry.secondary;
  }

  return mergeAndRankTmdbResults(rawQuery, primary, secondary);
}

interface RawTmdbImage {
  file_path: string;
  width: number;
  height: number;
  aspect_ratio: number;
  iso_639_1: string | null;
  vote_average?: number;
  vote_count?: number;
}

interface TmdbImagesResponse {
  posters?: RawTmdbImage[];
  backdrops?: RawTmdbImage[];
}

export async function getMovieImages(
  movieId: number,
  settings: AppSettings,
  includeAllLanguages = false,
): Promise<TmdbImageCandidate[]> {
  const params: Record<string, string> = {};
  if (!includeAllLanguages) {
    const primaryShort = (settings.primaryLanguage || 'it').slice(0, 2).toLowerCase();
    const secondaryShort = (settings.secondaryLanguage || 'en').slice(0, 2).toLowerCase();
    const langs = Array.from(new Set([primaryShort, secondaryShort, 'null']));
    params.include_image_language = langs.join(',');
  }

  const data = await fetchTmdbJson<TmdbImagesResponse>(
    `/movie/${movieId}/images`,
    params,
    settings,
  );

  const normalize = (raw: RawTmdbImage, kind: 'poster' | 'backdrop'): TmdbImageCandidate => {
    const width = raw.width || 0;
    const height = raw.height || 0;
    const ratio = raw.aspect_ratio || (height > 0 ? width / height : kind === 'poster' ? 2 / 3 : 16 / 9);
    const language = raw.iso_639_1 ?? null;
    return {
      filePath: raw.file_path,
      kind,
      category: classifyAspectRatio(ratio),
      width,
      height,
      aspectRatio: ratio,
      aspectRatioLabel: formatAspectRatioLabel(width, height),
      language,
      isTextless: language === null,
      voteAverage: raw.vote_average ?? 0,
      voteCount: raw.vote_count ?? 0,
      thumbUrl: buildTmdbImageUrl(raw.file_path, 'w342'),
      previewUrl: buildTmdbImageUrl(raw.file_path, 'w780'),
      originalUrl: buildTmdbImageUrl(raw.file_path, 'original'),
    };
  };

  const posters = (data.posters ?? []).map((p) => normalize(p, 'poster'));
  const backdrops = (data.backdrops ?? []).map((b) => normalize(b, 'backdrop'));

  return [...posters, ...backdrops];
}

interface TmdbMovieDetailsResponse {
  runtime?: number | null;
}

/**
 * Recupera la durata (in minuti) di un film da TMDB con cache locale in IndexedDB.
 */
export async function getMovieRuntime(
  movieId: number,
  settings: AppSettings,
): Promise<number | null> {
  const data = await fetchTmdbJson<TmdbMovieDetailsResponse>(
    `/movie/${movieId}`,
    { language: settings.primaryLanguage || 'it-IT' },
    settings,
  );
  if (typeof data.runtime === 'number' && Number.isFinite(data.runtime) && data.runtime > 0) {
    return Math.round(data.runtime);
  }
  return null;
}
