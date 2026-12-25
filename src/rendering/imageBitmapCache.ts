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
  maxSceneCacheSide: number;
  maxDpr: number;
}

export function getDeviceVramBudget(): DeviceVramBudget {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      tier: 'high',
      baseBudgetBytes: 72 * 1024 * 1024,
      hdBudgetBytes: 160 * 1024 * 1024,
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
      baseBudgetBytes: 36 * 1024 * 1024,
      hdBudgetBytes: 48 * 1024 * 1024,
      maxSceneCacheSide: 1440,
      maxDpr: 1.75,
    };
  }

  if ((typeof deviceMemory === 'number' && deviceMemory <= 6) || isCoarse) {
    return {
      tier: 'mid',
      baseBudgetBytes: 76 * 1024 * 1024,
      hdBudgetBytes: 96 * 1024 * 1024,
      maxSceneCacheSide: 1800,
      maxDpr: 2,
    };
  }

  return {
    tier: 'high',
    baseBudgetBytes: 96 * 1024 * 1024,
    hdBudgetBytes: 180 * 1024 * 1024,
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
  bytes: number;
}

export interface PreviewImageCacheOptions {
  baseBudgetBytes: number;
  hdBudgetBytes: number;
  maxConcurrent?: number;
  baseMaxWidth?: number;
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
}

function resolveSlotRequest(
  item: SlotItem,
  localAssetUrls: Record<string, string>,
  tier: 'base' | 'hd',
  tmdbSize: TmdbPreviewSize,
  baseMaxWidth?: number,
): ResolvedRequestInfo | null {
  const img = item.image;
  if (!img) return null;

  if (img.kind === 'local') {
    const url =
      (img.localAssetId && localAssetUrls[img.localAssetId]) || img.embeddedDataUrl || null;
    if (!url) return null;
    return {
      key: `local:${img.localAssetId ?? item.slotId}:${tier}`,
      url,
      maxWidth: tier === 'base' ? baseMaxWidth ?? 360 : 1200,
    };
  }

  if (img.kind === 'tmdb' && img.filePath) {
    const url = buildTmdbImageUrl(img.filePath, tmdbSize);
    const fallbackUrl =
      tmdbSize !== 'w780'
        ? ensureCorsImageUrl(img.previewUrl || buildTmdbImageUrl(img.filePath, 'w780'))
        : undefined;
    return {
      key: `tmdb:${img.filePath}:${tmdbSize}`,
      url,
      fallbackUrl,
      filePath: img.filePath,
      tmdbSize,
      // On small collages (<=25) base tier is w780: keep full sharpness so zoom-in needs zero extra download
      maxWidth: tier === 'base' && tmdbSize !== 'w780' ? baseMaxWidth ?? 342 : undefined,
    };
  }

  if (img.url) {
    return {
      key: `remote:${img.url}:${tier}`,
      url: ensureCorsImageUrl(img.url),
      maxWidth: tier === 'base' ? baseMaxWidth ?? 360 : 1200,
    };
  }

  return null;
}

export class PreviewImageCache {
  private readonly baseBudgetBytes: number;
  private readonly hdBudgetBytes: number;
  private readonly maxConcurrent: number;
  private readonly baseMaxWidth: number | undefined;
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
    this.loader = options.loader ?? defaultImageLoader;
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
    while (store.getBytes() > store.budget && store.map.size > 0) {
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
  ): CacheEntry | undefined {
    const minRank = TMDB_SIZE_RANK[minSize];
    let bestMap: Map<string, CacheEntry> | null = null;
    let bestEntry: CacheEntry | undefined;
    let bestRank = Infinity;

    for (const map of [this.hdEntries, this.baseEntries]) {
      for (const [, entry] of map) {
        if (entry.filePath !== filePath || !entry.tmdbSize) continue;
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

  getBestDrawable(
    item: SlotItem,
    localAssetUrls: Record<string, string>,
    preferredTmdbSize: TmdbPreviewSize,
    baseTmdbSize: TmdbPreviewSize,
  ): DrawableSource | null {
    const hdReq = resolveSlotRequest(item, localAssetUrls, 'hd', preferredTmdbSize, this.baseMaxWidth);
    if (hdReq) {
      const hdHit = this.touch(this.hdEntries, hdReq.key);
      if (hdHit) return hdHit.source;
      const hdInBase = this.touch(this.baseEntries, hdReq.key);
      if (hdInBase) return hdInBase.source;
      if (hdReq.filePath && hdReq.tmdbSize) {
        const gte = this.findCachedGte(hdReq.filePath, hdReq.tmdbSize);
        if (gte) return gte.source;
      }
    }

    const baseReq = resolveSlotRequest(item, localAssetUrls, 'base', baseTmdbSize, this.baseMaxWidth);
    if (baseReq) {
      const baseHit = this.touch(this.baseEntries, baseReq.key);
      if (baseHit) return baseHit.source;
      if (baseReq.filePath && baseReq.tmdbSize) {
        const gte = this.findCachedGte(baseReq.filePath, baseReq.tmdbSize);
        if (gte) return gte.source;
      }
    }

    if (item.image?.kind === 'tmdb' && item.image.filePath) {
      const fp = item.image.filePath;
      for (const [, entry] of this.hdEntries) {
        if (entry.filePath === fp) return entry.source;
      }
      for (const [, entry] of this.baseEntries) {
        if (entry.filePath === fp) return entry.source;
      }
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
    const info = resolveSlotRequest(item, localAssetUrls, tier, tmdbSize, this.baseMaxWidth);
    if (!info) return;

    const store = this.getMapAndBudget(tier);
    if (store.map.has(info.key) || this.failedKeys.has(info.key) || this.inFlight.has(info.key)) {
      return;
    }
    if (tier === 'hd' && this.baseEntries.has(info.key)) {
      return;
    }
    // Reuse any cached TMDB entry with resolution >= requested size (never re-download smaller)
    if (info.filePath && info.tmdbSize && this.findCachedGte(info.filePath, info.tmdbSize)) {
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
