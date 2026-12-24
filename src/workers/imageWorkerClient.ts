import {
  extractDominantColorMainThread,
  getCachedDominantColor,
  setCachedDominantColor,
  tuneAmbientHex,
  type DominantColor,
} from '../domain/colorSort.ts';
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
      // Disabilita il worker se il browser non riesce a caricarlo e ripiega sul main thread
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
  | Omit<Extract<ImageWorkerRequest, { type: 'render-ambient-bg' }>, 'id'>;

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

/**
 * Estrae il colore dominante (RGB + HSL + hex) preferendo il Web Worker con OffscreenCanvas
 * e facendo fallback automatico sul main thread se necessario.
 */
export async function extractDominantColorOffThread(
  src: string,
  useCrossOrigin = true,
): Promise<DominantColor | null> {
  if (!src) return null;
  const cached = getCachedDominantColor(src);
  if (cached !== undefined) return cached;

  if (supportsImageWorker()) {
    try {
      const result = await callWorker<DominantColor | null>({
        type: 'extract-color',
        src,
        useCrossOrigin,
      });
      setCachedDominantColor(src, result);
      return result;
    } catch {
      // Fallback sul main thread (es. URL non fetchabile dal worker o CORS strict)
    }
  }

  return extractDominantColorMainThread(src, useCrossOrigin);
}

/**
 * Estrae i colori dominanti per un batch di slot con concorrenza controllata e cache.
 */
export async function extractDominantColorsBatch(
  entries: Array<{ slotId: string; src: string; isLocal?: boolean }>,
  concurrency = 4,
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
      out[entry.slotId] = await extractDominantColorOffThread(entry.src, !entry.isLocal);
    }
  });

  await Promise.all(workers);
  return out;
}

/**
 * Misura dimensioni originali e genera una thumbnail locale off-thread (se supportato),
 * con fallback sicuro sul main thread tramite <img>.
 */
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

function renderAmbientBgMainThread(params: AmbientRenderParams): string | null {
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

  const outW = safeAspect >= 1 ? 160 : Math.max(48, Math.round(160 * safeAspect));
  const outH = safeAspect >= 1 ? Math.max(48, Math.round(160 / safeAspect)) : 160;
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

  try {
    return outCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Genera (con cache) una data URL PNG leggera dello sfondo ambient blur
 * sfruttando OffscreenCanvas nel Web Worker (o fallback su canvas main-thread).
 */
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

  const fallback = renderAmbientBgMainThread({
    ...params,
    blurAmount,
    saturationPct,
    brightnessPct,
  });
  if (fallback) {
    ambientBgCache.set(cacheKey, fallback);
  }
  return fallback;
}
