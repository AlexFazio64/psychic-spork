import { ensureCorsImageUrl } from '../api/tmdb.ts';
import {
  extractDominantColorMainThread,
  getCachedDominantColor,
  setCachedDominantColor,
  tuneAmbientHex,
  type DominantColor,
} from '../domain/colorSort.ts';
import type { DominantColorAlgorithm } from '../domain/types.ts';
import type { ImageWorkerRequest, ImageWorkerResponse } from './imageWorker.ts';

type PendingEntry = {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
};

let workerInstance: Worker | null = null;
let workerDisabled = false;
let nextRequestId = 1;
const pending = new Map<number, PendingEntry>();
const ambientBgCache = new Map<string, string>();

export function supportsImageWorker(): boolean {
  return (
    !workerDisabled &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  );
}

function getWorker(): Worker | null {
  if (!supportsImageWorker()) return null;
  if (workerInstance) return workerInstance;

  try {
    const worker = new Worker(new URL('./imageWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.ok) {
        entry.resolve(msg.result);
      } else {
        entry.reject(new Error(msg.error));
      }
    };
    worker.onerror = () => {
      workerDisabled = true;
      workerInstance = null;
      for (const [, entry] of pending) {
        entry.reject(new Error('ImageWorker errore runtime.'));
      }
      pending.clear();
    };
    workerInstance = worker;
    return worker;
  } catch {
    workerDisabled = true;
    return null;
  }
}

type RequestPayload =
  | Omit<Extract<ImageWorkerRequest, { type: 'extract-color' }>, 'id'>
  | Omit<Extract<ImageWorkerRequest, { type: 'create-thumbnail' }>, 'id'>
  | Omit<Extract<ImageWorkerRequest, { type: 'decode-image' }>, 'id'>
  | Omit<Extract<ImageWorkerRequest, { type: 'render-ambient-bg' }>, 'id'>
  | Omit<Extract<ImageWorkerRequest, { type: 'render-ambient-bitmap' }>, 'id'>;

function callWorker<T>(payload: RequestPayload): Promise<T> {
  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new Error('ImageWorker non disponibile.'));
  }
  const id = nextRequestId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: (v) => resolve(v as T),
      reject,
    });
    worker.postMessage({ ...payload, id } as ImageWorkerRequest);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Errore lettura Blob.'));
    reader.readAsDataURL(blob);
  });
}

export function clearAmbientBgCache(): void {
  ambientBgCache.clear();
}

export async function extractDominantColorOffThread(
  rawSrc: string,
  useCrossOrigin = true,
  rawFallbackSrc?: string,
  algorithm: DominantColorAlgorithm = 'balanced',
): Promise<DominantColor | null> {
  if (!rawSrc) return null;
  const src = useCrossOrigin ? ensureCorsImageUrl(rawSrc) : rawSrc;
  const fallbackSrc =
    rawFallbackSrc && useCrossOrigin ? ensureCorsImageUrl(rawFallbackSrc) : rawFallbackSrc;

  const cached = getCachedDominantColor(src, algorithm);
  if (cached) return cached;

  if (supportsImageWorker()) {
    try {
      const result = await callWorker<DominantColor | null>({
        type: 'extract-color',
        src,
        fallbackSrc,
        useCrossOrigin,
        algorithm,
      });
      if (result) {
        setCachedDominantColor(src, result, algorithm);
        return result;
      }
    } catch {
      // Fallback sul main thread
    }
  }

  const primary = await extractDominantColorMainThread(src, useCrossOrigin, algorithm);
  if (primary) return primary;
  if (fallbackSrc && fallbackSrc !== src) {
    const fb = await extractDominantColorMainThread(fallbackSrc, useCrossOrigin, algorithm);
    if (fb) {
      setCachedDominantColor(src, fb, algorithm);
      return fb;
    }
  }
  return null;
}

export async function extractDominantColorsBatch(
  entries: Array<{ slotId: string; src: string; fallbackSrc?: string; isLocal?: boolean }>,
  concurrency = 4,
  algorithm: DominantColorAlgorithm = 'balanced',
): Promise<Record<string, DominantColor | null>> {
  const out: Record<string, DominantColor | null> = {};
  if (entries.length === 0) return out;

  const limit = Math.max(1, Math.min(8, concurrency));
  let cursor = 0;

  const workers = Array.from({ length: Math.min(limit, entries.length) }, async () => {
    while (cursor < entries.length) {
      const idx = cursor++;
      const entry = entries[idx];
      if (!entry) continue;
      out[entry.slotId] = await extractDominantColorOffThread(
        entry.src,
        !entry.isLocal,
        entry.fallbackSrc,
        algorithm,
      );
    }
  });

  await Promise.all(workers);
  return out;
}

export async function decodeImageBitmapOffThread(
  rawSrc: string,
  options: { maxWidth?: number; useCrossOrigin?: boolean } = {},
): Promise<{ bitmap: ImageBitmap; width: number; height: number } | null> {
  if (!rawSrc) return null;
  const useCors = options.useCrossOrigin !== false;
  const src = useCors ? ensureCorsImageUrl(rawSrc) : rawSrc;

  if (supportsImageWorker()) {
    try {
      const res = await callWorker<{ bitmap: ImageBitmap; width: number; height: number } | null>({
        type: 'decode-image',
        src,
        maxWidth: options.maxWidth,
        useCrossOrigin: options.useCrossOrigin,
      });
      if (res) return res;
    } catch {
      // Fallback sotto
    }
  }

  if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
    try {
      const isLocal = src.startsWith('blob:') || src.startsWith('data:');
      const mode: RequestMode = options.useCrossOrigin === false ? 'no-cors' : 'cors';
      let response: Response;
      try {
        response = await fetch(
          src,
          isLocal ? undefined : { mode, credentials: 'omit' },
        );
      } catch (err) {
        if (isLocal || mode !== 'cors') throw err;
        response = await fetch(src, {
          mode: 'cors',
          credentials: 'omit',
          cache: 'reload',
        });
      }
      if (!response.ok) return null;
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);
      return { bitmap, width: bitmap.width, height: bitmap.height };
    } catch {
      return null;
    }
  }

  return null;
}

export async function inspectAndThumbnailLocalBlob(
  blob: Blob,
  maxSize = 320,
): Promise<{ width: number; height: number; thumbnailBlob: Blob | null }> {
  if (supportsImageWorker()) {
    try {
      return await callWorker<{ width: number; height: number; thumbnailBlob: Blob | null }>({
        type: 'create-thumbnail',
        blob,
        maxSize,
      });
    } catch {
      // Fallback sul main thread
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 0,
        height: img.naturalHeight || 0,
        thumbnailBlob: null,
      });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0, thumbnailBlob: null });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

export interface AmbientRenderParams {
  cols: number;
  rows: number;
  colors: string[];
  fallbackHex: string;
  blurAmount?: number;
  saturationPct?: number;
  brightnessPct?: number;
  aspectRatio: number;
}

function renderAmbientBgCanvasMainThread(params: AmbientRenderParams): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cols = Math.max(1, Math.floor(params.cols));
  const rows = Math.max(1, Math.floor(params.rows));
  const safeAspect =
    Number.isFinite(params.aspectRatio) && params.aspectRatio > 0 ? params.aspectRatio : 16 / 9;
  const blurAmount = params.blurAmount ?? 65;
  const sat = params.saturationPct ?? 120;
  const bri = params.brightnessPct ?? 55;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = cols;
  srcCanvas.height = rows;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const raw = params.colors[idx] || params.fallbackHex;
      srcCtx.fillStyle = tuneAmbientHex(raw, sat, bri);
      srcCtx.fillRect(c, r, 1, 1);
    }
  }

  const outW = safeAspect >= 1 ? 180 : Math.max(48, Math.round(180 * safeAspect));
  const outH = safeAspect >= 1 ? Math.max(48, Math.round(180 / safeAspect)) : 180;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.fillStyle = params.fallbackHex;
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const blurPx = Math.max(0, Math.min(36, Math.round((blurAmount / 100) * 28)));
  if (blurPx > 0 && 'filter' in outCtx) {
    outCtx.filter = `blur(${blurPx}px)`;
    const pad = blurPx * 1.4;
    outCtx.drawImage(srcCanvas, -pad, -pad, outW + pad * 2, outH + pad * 2);
    outCtx.filter = 'none';
  } else {
    outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
  }

  return outCanvas;
}

export async function renderAmbientBgBitmap(
  params: AmbientRenderParams,
): Promise<ImageBitmap | null> {
  const blurAmount = params.blurAmount ?? 65;
  const saturationPct = params.saturationPct ?? 120;
  const brightnessPct = params.brightnessPct ?? 55;

  if (supportsImageWorker()) {
    try {
      const { bitmap } = await callWorker<{ bitmap: ImageBitmap }>({
        type: 'render-ambient-bitmap',
        cols: params.cols,
        rows: params.rows,
        colors: params.colors,
        fallbackHex: params.fallbackHex,
        blurAmount,
        saturationPct,
        brightnessPct,
        aspectRatio: params.aspectRatio,
      });
      return bitmap;
    } catch {
      // Fallback sul main thread
    }
  }

  if (typeof createImageBitmap !== 'function') return null;
  const canvas = renderAmbientBgCanvasMainThread({
    ...params,
    blurAmount,
    saturationPct,
    brightnessPct,
  });
  if (!canvas) return null;
  try {
    return await createImageBitmap(canvas);
  } catch {
    return null;
  }
}

export async function renderAmbientBgDataUrl(params: AmbientRenderParams): Promise<string | null> {
  const blurAmount = params.blurAmount ?? 65;
  const saturationPct = params.saturationPct ?? 120;
  const brightnessPct = params.brightnessPct ?? 55;
  const cacheKey = `${params.cols}x${params.rows}|${params.aspectRatio.toFixed(2)}|${blurAmount}|${saturationPct}|${brightnessPct}|${params.fallbackHex}|${params.colors.join(',')}`;

  const cached = ambientBgCache.get(cacheKey);
  if (cached) return cached;

  if (supportsImageWorker()) {
    try {
      const { blob } = await callWorker<{ blob: Blob }>({
        type: 'render-ambient-bg',
        cols: params.cols,
        rows: params.rows,
        colors: params.colors,
        fallbackHex: params.fallbackHex,
        blurAmount,
        saturationPct,
        brightnessPct,
        aspectRatio: params.aspectRatio,
      });
      const dataUrl = await blobToDataUrl(blob);
      ambientBgCache.set(cacheKey, dataUrl);
      return dataUrl;
    } catch {
      // Fallback sul main thread
    }
  }

  const canvas = renderAmbientBgCanvasMainThread({
    ...params,
    blurAmount,
    saturationPct,
    brightnessPct,
  });
  if (!canvas) return null;
  try {
    const dataUrl = canvas.toDataURL('image/png');
    ambientBgCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}
