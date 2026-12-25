import {
  buildTmdbImageUrl,
  ensureCorsImageUrl,
  toNoCorsFallbackUrl,
} from '../api/tmdb.ts';
import { TMDB_SIZE_RANK, type TmdbPreviewSize } from '../domain/images.ts';
import type { SlotItem } from '../domain/types.ts';
import { decodeImageBitmapOffThread } from '../workers/imageWorkerClient.ts';
import type { DrawableSource } from './canvasScene.ts';

export type DeviceTier = 'low' | 'mid' | 'high';

export interface DeviceVramBudget {
  tier: DeviceTier;
  baseBudgetBytes: number;
  hdBudgetBytes: number;
  hdMaxWidth: number;
  maxVisibleHdSlots: number;
  maxSceneCacheSide: number;
  maxDpr: number;
}

export const TMDB_NATIVE_WIDTH: Record<TmdbPreviewSize, number> = {
  w185: 185,
  w342: 342,
  w500: 500,
  w780: 780,
  original: 2000,
};

/**
 * Calcola la larghezza massima sicura per ogni bitmap del tier `base` in modo che
 * TUTTI gli slot del progetto entrino simultaneamente nel budget VRAM `base` (<= 78%)
 * senza mai innescare cicli di eviction/reload.
 */
export function computeSafeBaseMaxWidth(
  totalSlots: number,
  baseBudgetBytes: number,
): number {
  const safeSlots = Math.max(1, totalSlots);
  const maxW = Math.floor(Math.sqrt((baseBudgetBytes * 0.78) / (6 * safeSlots)));
  return Math.max(160, Math.min(780, maxW));
}

export function getDeviceVramBudget(): DeviceVramBudget {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      tier: 'high',
      baseBudgetBytes: 112 * 1024 * 1024,
      hdBudgetBytes: 240 * 1024 * 1024,
      hdMaxWidth: 2000,
      maxVisibleHdSlots: 36,
      maxSceneCacheSide: 2048,
      maxDpr: 2,
    };
  }

  const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory;
  const isCoarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const minViewportSide = Math.min(window.innerWidth || 1024, window.innerHeight || 768);

  if ((typeof deviceMemory === 'number' && deviceMemory <= 4) || (isCoarse && minViewportSide < 600)) {
    return {
      tier: 'low',
      baseBudgetBytes: 44 * 1024 * 1024,
      hdBudgetBytes: 64 * 1024 * 1024,
      hdMaxWidth: 1080,
      maxVisibleHdSlots: 14,
      maxSceneCacheSide: 1440,
      maxDpr: 1.75,
    };
  }

  if ((typeof deviceMemory === 'number' && deviceMemory <= 6) || isCoarse) {
    return {
      tier: 'mid',
      baseBudgetBytes: 96 * 1024 * 1024,
      hdBudgetBytes: 128 * 1024 * 1024,
      hdMaxWidth: 1440,
      maxVisibleHdSlots: 24,
      maxSceneCacheSide: 1800,
      maxDpr: 2,
    };
  }

  return {
    tier: 'high',
    baseBudgetBytes: 112 * 1024 * 1024,
    hdBudgetBytes: 240 * 1024 * 1024,
    hdMaxWidth: 2000,
    maxVisibleHdSlots: 36,
    maxSceneCacheSide: 2048,
    maxDpr: 2,
  };
}

export function selectBaseTmdbSize(
  totalSlots: number,
  previewQuality: 'balanced' | 'original',
  deviceTier: DeviceTier = 'mid',
): TmdbPreviewSize {
  // Ibrido C+B2: sui collage normali scarichiamo direttamente w780 una sola volta
  if (totalSlots <= 25) {
    return 'w780';
  }
  if (totalSlots >= 48 && previewQuality === 'balanced' && deviceTier === 'low') {
    return 'w185';
  }
  return 'w342';
}

export function selectZoomTmdbSize(
  slotWidthPx: number,
  effectiveScale: number,
  dpr: number,
  previewQuality: 'balanced' | 'original',
): TmdbPreviewSize {
  const safeDpr = Math.min(2, Math.max(1, Number.isFinite(dpr) ? dpr : 1));
  const px = Math.max(0, slotWidthPx) * Math.max(0.02, effectiveScale) * safeDpr;
  if (px <= 185) return 'w185';
  if (px <= 342) return 'w342';
  if (previewQuality === 'original' && px > 780) return 'original';
  return 'w780';
}

export interface LoadedDrawable {
  source: DrawableSource;
  width: number;
  height: number;
}

interface CacheEntry extends LoadedDrawable {
  key: string;
  filePath?: string;
  tmdbSize?: TmdbPreviewSize;
  capped?: boolean;
  bytes: number;
}

export interface PreviewImageCacheOptions {
  baseBudgetBytes: number;
  hdBudgetBytes: number;
  maxConcurrent?: number;
  baseMaxWidth?: number;
  hdMaxWidth?: number;
  loader?: (url: string, options: { maxWidth?: number; fallbackUrl?: string }) => Promise<LoadedDrawable | null>;
}

function closeDrawable(source: DrawableSource): void {
  const maybeBitmap = source as { close?: () => void };
  if (typeof maybeBitmap.close === 'function') {
    try {
      maybeBitmap.close();
    } catch {
      // ignore already closed
    }
  }
}

function loadHtmlImage(src: string, useCrossOrigin: boolean): Promise<LoadedDrawable | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const isLocal = src.startsWith('blob:') || src.startsWith('data:');
    if (useCrossOrigin && !isLocal) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || 1,
        height: img.naturalHeight || 1,
      });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function defaultImageLoader(
  rawUrl: string,
  options: { maxWidth?: number; fallbackUrl?: string },
): Promise<LoadedDrawable | null> {
  const isLocal = rawUrl.startsWith('blob:') || rawUrl.startsWith('data:');
  const url = isLocal ? rawUrl : ensureCorsImageUrl(rawUrl);
  const fallbackUrl = options.fallbackUrl ? ensureCorsImageUrl(options.fallbackUrl) : undefined;

  // Prefer Worker ImageBitmap decode (zero-copy + off-thread, includes cache: 'reload' CORS heal)
  const decoded = await decodeImageBitmapOffThread(url, {
    maxWidth: options.maxWidth,
    useCrossOrigin: !isLocal,
  });
  if (decoded) {
    return {
      source: decoded.bitmap,
      width: decoded.width,
      height: decoded.height,
    };
  }

  // Fallback chain resilient to #40/#46
  const htmlCors = await loadHtmlImage(url, !isLocal);
  if (htmlCors) return htmlCors;

  if (fallbackUrl && fallbackUrl !== url) {
    const fbDecoded = await decodeImageBitmapOffThread(fallbackUrl, {
      maxWidth: options.maxWidth,
      useCrossOrigin: true,
    });
    if (fbDecoded) {
      return {
        source: fbDecoded.bitmap,
        width: fbDecoded.width,
        height: fbDecoded.height,
      };
    }
    const fbHtml = await loadHtmlImage(fallbackUrl, true);
    if (fbHtml) return fbHtml;
  }

  if (!isLocal) {
    // Disjoint ?nocors=1 cache key so no-CORS display fallback can NEVER poison ?cors=1
    return loadHtmlImage(toNoCorsFallbackUrl(rawUrl), false);
  }
  return null;
}

interface ResolvedRequestInfo {
  key: string;
  url: string;
  maxWidth?: number;
  fallbackUrl?: string;
  filePath?: string;
  tmdbSize?: TmdbPreviewSize;
  capped?: boolean;
}

function resolveSlotRequest(
  item: SlotItem,
  localAssetUrls: Record<string, string>,
  tier: 'base' | 'hd',
  tmdbSize: TmdbPreviewSize,
  baseMaxWidth?: number,
  hdMaxWidth?: number,
): ResolvedRequestInfo | null {
  const img = item.image;
  if (!img) return null;

  if (img.kind === 'local') {
    const url =
      (img.localAssetId && localAssetUrls[img.localAssetId]) || img.embeddedDataUrl || null;
    if (!url) return null;
    const cap = tier === 'base' ? baseMaxWidth ?? 360 : hdMaxWidth ?? 1600;
    return {
      key: `local:${img.localAssetId ?? item.slotId}:${tier}:${cap}`,
      url,
      maxWidth: cap,
      capped: tier === 'base',
    };
  }

  if (img.kind === 'tmdb' && img.filePath) {
    const url = buildTmdbImageUrl(img.filePath, tmdbSize);
    const fallbackUrl =
      tmdbSize !== 'w780'
        ? ensureCorsImageUrl(img.previewUrl || buildTmdbImageUrl(img.filePath, 'w780'))
        : undefined;
    const nativeW = TMDB_NATIVE_WIDTH[tmdbSize];

    if (tier === 'base') {
      const effectiveBaseMax = baseMaxWidth ?? 342;
      const isCapped = effectiveBaseMax < nativeW;
      return {
        key: isCapped
          ? `tmdb:${img.filePath}:${tmdbSize}:b${effectiveBaseMax}`
          : `tmdb:${img.filePath}:${tmdbSize}`,
        url,
        fallbackUrl,
        filePath: img.filePath,
        tmdbSize,
        capped: isCapped,
        // Always cap base decode to min(nativeW, effectiveBaseMax) so w780 fallback URLs never blow up base budget
        maxWidth: Math.min(nativeW, effectiveBaseMax),
      };
    }

    return {
      key: `tmdb:${img.filePath}:${tmdbSize}`,
      url,
      fallbackUrl,
      filePath: img.filePath,
      tmdbSize,
      capped: false,
      maxWidth: hdMaxWidth,
    };
  }

  if (img.url) {
    const cap = tier === 'base' ? baseMaxWidth ?? 360 : hdMaxWidth ?? 1600;
    return {
      key: `remote:${img.url}:${tier}:${cap}`,
      url: ensureCorsImageUrl(img.url),
      maxWidth: cap,
      capped: tier === 'base',
    };
  }

  return null;
}

export class PreviewImageCache {
  private readonly baseBudgetBytes: number;
  private readonly hdBudgetBytes: number;
  private readonly maxConcurrent: number;
  private baseMaxWidth: number | undefined;
  private readonly hdMaxWidth: number | undefined;
  private readonly loader: (
    url: string,
    options: { maxWidth?: number; fallbackUrl?: string },
  ) => Promise<LoadedDrawable | null>;

  private readonly baseEntries = new Map<string, CacheEntry>();
  private readonly hdEntries = new Map<string, CacheEntry>();
  private baseBytes = 0;
  private hdBytes = 0;

  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly failedKeys = new Set<string>();
  private readonly queue: Array<{
    tier: 'base' | 'hd';
    info: ResolvedRequestInfo;
    onLoaded: () => void;
  }> = [];
  private activeCount = 0;
  private disposed = false;

  constructor(options: PreviewImageCacheOptions) {
    this.baseBudgetBytes = Math.max(1, options.baseBudgetBytes);
    this.hdBudgetBytes = Math.max(1, options.hdBudgetBytes);
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 6);
    this.baseMaxWidth = options.baseMaxWidth;
    this.hdMaxWidth = options.hdMaxWidth;
    this.loader = options.loader ?? defaultImageLoader;
  }

  setBaseMaxWidth(nextMaxWidth: number | undefined): void {
    this.baseMaxWidth = nextMaxWidth;
  }

  clearFailedKeys(): void {
    this.failedKeys.clear();
  }

  getStats(): { baseCount: number; hdCount: number; baseBytes: number; hdBytes: number } {
    return {
      baseCount: this.baseEntries.size,
      hdCount: this.hdEntries.size,
      baseBytes: this.baseBytes,
      hdBytes: this.hdBytes,
    };
  }

  private getMapAndBudget(tier: 'base' | 'hd') {
    return tier === 'base'
      ? {
          map: this.baseEntries,
          budget: this.baseBudgetBytes,
          getBytes: () => this.baseBytes,
          setBytes: (v: number) => {
            this.baseBytes = v;
          },
        }
      : {
          map: this.hdEntries,
          budget: this.hdBudgetBytes,
          getBytes: () => this.hdBytes,
          setBytes: (v: number) => {
            this.hdBytes = v;
          },
        };
  }

  private touch(map: Map<string, CacheEntry>, key: string): CacheEntry | undefined {
    const entry = map.get(key);
    if (!entry) return undefined;
    map.delete(key);
    map.set(key, entry);
    return entry;
  }

  private insert(tier: 'base' | 'hd', entry: CacheEntry): void {
    const store = this.getMapAndBudget(tier);
    const existing = store.map.get(entry.key);
    if (existing) {
      store.setBytes(Math.max(0, store.getBytes() - existing.bytes));
      store.map.delete(entry.key);
      if (existing.source !== entry.source) {
        closeDrawable(existing.source);
      }
    }

    store.map.set(entry.key, entry);
    store.setBytes(store.getBytes() + entry.bytes);
    this.evictToBudget(tier);
  }

  private evictToBudget(tier: 'base' | 'hd'): void {
    const store = this.getMapAndBudget(tier);
    // Keep at least 1 entry so an unusually large single bitmap never self-evicts on insert
    while (store.getBytes() > store.budget && store.map.size > 1) {
      const oldestKey = store.map.keys().next().value as string | undefined;
      if (!oldestKey) break;
      const oldest = store.map.get(oldestKey);
      store.map.delete(oldestKey);
      if (oldest) {
        store.setBytes(Math.max(0, store.getBytes() - oldest.bytes));
        closeDrawable(oldest.source);
      }
    }
  }

  private findCachedGte(
    filePath: string,
    minSize: TmdbPreviewSize,
    allowCapped: boolean,
  ): CacheEntry | undefined {
    const minRank = TMDB_SIZE_RANK[minSize];
    let bestMap: Map<string, CacheEntry> | null = null;
    let bestEntry: CacheEntry | undefined;
    let bestRank = Infinity;

    for (const map of [this.hdEntries, this.baseEntries]) {
      for (const [, entry] of map) {
        if (entry.filePath !== filePath || !entry.tmdbSize) continue;
        if (!allowCapped && entry.capped) continue;
        const rank = TMDB_SIZE_RANK[entry.tmdbSize];
        if (rank >= minRank && rank < bestRank) {
          bestRank = rank;
          bestEntry = entry;
          bestMap = map;
          if (rank === minRank) break;
        }
      }
      if (bestRank === minRank) break;
    }

    if (bestEntry && bestMap) {
      return this.touch(bestMap, bestEntry.key);
    }
    return undefined;
  }

  private findHighestResForFilePath(filePath: string): CacheEntry | undefined {
    let bestMap: Map<string, CacheEntry> | null = null;
    let bestEntry: CacheEntry | undefined;
    let bestScore = -1;

    for (const map of [this.hdEntries, this.baseEntries]) {
      for (const [, entry] of map) {
        if (entry.filePath !== filePath) continue;
        const rankScore = entry.tmdbSize ? TMDB_SIZE_RANK[entry.tmdbSize] * 10000 : 0;
        const uncappedBonus = entry.capped ? 0 : 5000;
        const score = Math.max(entry.width * 10, rankScore + uncappedBonus);
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
          bestMap = map;
        }
      }
    }

    if (bestEntry && bestMap) {
      return this.touch(bestMap, bestEntry.key);
    }
    return undefined;
  }

  getBestDrawable(
    item: SlotItem,
    localAssetUrls: Record<string, string>,
    preferredTmdbSize: TmdbPreviewSize,
    baseTmdbSize: TmdbPreviewSize,
  ): DrawableSource | null {
    const hdReq = resolveSlotRequest(
      item,
      localAssetUrls,
      'hd',
      preferredTmdbSize,
      this.baseMaxWidth,
      this.hdMaxWidth,
    );
    if (hdReq) {
      const hdHit = this.touch(this.hdEntries, hdReq.key);
      if (hdHit) return hdHit.source;
      const hdInBase = this.baseEntries.get(hdReq.key);
      if (hdInBase && !hdInBase.capped) {
        return this.touch(this.baseEntries, hdReq.key)!.source;
      }
      if (hdReq.filePath && hdReq.tmdbSize) {
        const gte = this.findCachedGte(hdReq.filePath, hdReq.tmdbSize, false);
        if (gte) return gte.source;
      }
    }

    // Monotonic LOD fallback for TMDB: while a higher size (e.g. 'original') is loading,
    // keep displaying the highest-res cached bitmap (e.g. 'w780' in hdEntries) rather than dropping to 'base'!
    if (item.image?.kind === 'tmdb' && item.image.filePath) {
      const highest = this.findHighestResForFilePath(item.image.filePath);
      if (highest) return highest.source;
      return null;
    }

    const baseReq = resolveSlotRequest(
      item,
      localAssetUrls,
      'base',
      baseTmdbSize,
      this.baseMaxWidth,
      this.hdMaxWidth,
    );
    if (baseReq) {
      const baseHit = this.touch(this.baseEntries, baseReq.key);
      if (baseHit) return baseHit.source;
    }

    return null;
  }

  requestSlotImage(
    item: SlotItem,
    localAssetUrls: Record<string, string>,
    tier: 'base' | 'hd',
    tmdbSize: TmdbPreviewSize,
    onLoaded: () => void,
  ): void {
    if (this.disposed) return;
    const info = resolveSlotRequest(
      item,
      localAssetUrls,
      tier,
      tmdbSize,
      this.baseMaxWidth,
      this.hdMaxWidth,
    );
    if (!info) return;

    const store = this.getMapAndBudget(tier);
    if (store.map.has(info.key) || this.failedKeys.has(info.key) || this.inFlight.has(info.key)) {
      return;
    }
    if (tier === 'hd') {
      const inBase = this.baseEntries.get(info.key);
      if (inBase && !inBase.capped) {
        return;
      }
    }
    // Reuse any cached TMDB entry with resolution >= requested size (uncapped required for 'hd')
    if (
      info.filePath &&
      info.tmdbSize &&
      this.findCachedGte(info.filePath, info.tmdbSize, tier === 'base')
    ) {
      return;
    }
    if (this.queue.some((q) => q.info.key === info.key)) {
      return;
    }

    const job = { tier, info, onLoaded };
    // Prioritize visible HD upgrades over background base loads
    if (tier === 'hd') {
      this.queue.unshift(job);
    } else {
      this.queue.push(job);
    }
    this.pumpQueue();
  }

  private pumpQueue(): void {
    if (this.disposed) return;
    while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const job = this.queue.shift()!;
      const { tier, info, onLoaded } = job;
      if (this.inFlight.has(info.key)) continue;

      this.activeCount++;
      const promise = this.loader(info.url, {
        maxWidth: info.maxWidth,
        fallbackUrl: info.fallbackUrl,
      })
        .then((loaded) => {
          if (this.disposed) {
            if (loaded) closeDrawable(loaded.source);
            return;
          }
          if (!loaded) {
            this.failedKeys.add(info.key);
            return;
          }
          const bytes = Math.max(1, loaded.width * loaded.height * 4);
          this.insert(tier, {
            key: info.key,
            filePath: info.filePath,
            tmdbSize: info.tmdbSize,
            capped: info.capped,
            source: loaded.source,
            width: loaded.width,
            height: loaded.height,
            bytes,
          });
          onLoaded();
        })
        .catch(() => {
          this.failedKeys.add(info.key);
        })
        .finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.inFlight.delete(info.key);
          this.pumpQueue();
        });

      this.inFlight.set(info.key, promise);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.queue.length = 0;
    this.inFlight.clear();
    for (const [, entry] of this.baseEntries) {
      closeDrawable(entry.source);
    }
    for (const [, entry] of this.hdEntries) {
      closeDrawable(entry.source);
    }
    this.baseEntries.clear();
    this.hdEntries.clear();
    this.baseBytes = 0;
    this.hdBytes = 0;
  }
}
