import { ensureCorsImageUrl } from '../domain/corsUrl.ts';
import {
  computeDominantColorFromPixels,
  tuneAmbientHex,
  type DominantColor,
} from '../domain/colorSort.ts';
import type { DominantColorAlgorithm } from '../domain/types.ts';
import { setCachedImageBlob } from '../storage/indexedDb.ts';

export type ImageWorkerRequest =
  | {
      id: number;
      type: 'extract-color';
      src?: string;
      fallbackSrc?: string;
      blob?: Blob;
      useCrossOrigin?: boolean;
      algorithm?: DominantColorAlgorithm;
    }
  | {
      id: number;
      type: 'create-thumbnail';
      blob: Blob;
      maxSize: number;
    }
  | {
      id: number;
      type: 'decode-image';
      src: string;
      maxWidth?: number;
      useCrossOrigin?: boolean;
    }
  | {
      id: number;
      type: 'render-ambient-bg';
      cols: number;
      rows: number;
      colors: string[];
      fallbackHex: string;
      blurAmount: number; // 0..100
      saturationPct: number; // 0..200
      brightnessPct: number; // 20..150
      aspectRatio: number; // width / height
    }
  | {
      id: number;
      type: 'render-ambient-bitmap';
      cols: number;
      rows: number;
      colors: string[];
      fallbackHex: string;
      blurAmount: number; // 0..100
      saturationPct: number; // 0..200
      brightnessPct: number; // 20..150
      aspectRatio: number; // width / height
    };

export type ImageWorkerResponse =
  | { id: number; ok: true; result: DominantColor | null }
  | {
      id: number;
      ok: true;
      result: { width: number; height: number; thumbnailBlob: Blob | null };
    }
  | {
      id: number;
      ok: true;
      result: { bitmap: ImageBitmap; width: number; height: number } | null;
    }
  | { id: number; ok: true; result: { blob: Blob } }
  | { id: number; ok: true; result: { bitmap: ImageBitmap } }
  | { id: number; ok: false; error: string };

interface MinimalWorkerScope {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null;
  postMessage: (message: ImageWorkerResponse, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as MinimalWorkerScope;

async function fetchImageBlobWithCorsRetry(
  rawSrc: string,
  useCrossOrigin = true,
): Promise<Blob> {
  const isLocalUrl = rawSrc.startsWith('blob:') || rawSrc.startsWith('data:');
  if (isLocalUrl) {
    const response = await fetch(rawSrc);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.blob();
  }

  const targetUrl = useCrossOrigin ? ensureCorsImageUrl(rawSrc) : rawSrc;
  const mode: RequestMode = useCrossOrigin === false ? 'no-cors' : 'cors';

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      mode,
      credentials: 'omit',
    });
  } catch (err) {
    if (mode !== 'cors') throw err;
    // Bypass and heal any stale non-CORS entry in the browser HTTP cache
    response = await fetch(targetUrl, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'reload',
    });
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.blob();
}

async function handleExtractColor(
  req: Extract<ImageWorkerRequest, { type: 'extract-color' }>,
): Promise<DominantColor | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    return null;
  }

  let blob = req.blob;
  if (!blob) {
    if (!req.src) return null;
    const useCors = req.useCrossOrigin !== false;
    try {
      blob = await fetchImageBlobWithCorsRetry(req.src, useCors);
    } catch {
      if (req.fallbackSrc && req.fallbackSrc !== req.src) {
        try {
          blob = await fetchImageBlobWithCorsRetry(req.fallbackSrc, useCors);
        } catch {
          return null;
        }
      } else {
        return null;
      }
    }
  }

  const bitmap = await createImageBitmap(blob);
  try {
    const w = 24;
    const h = 36;
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return computeDominantColorFromPixels(data, req.algorithm ?? 'balanced', w, h);
  } finally {
    bitmap.close();
  }
}

async function handleCreateThumbnail(
  req: Extract<ImageWorkerRequest, { type: 'create-thumbnail' }>,
): Promise<{ width: number; height: number; thumbnailBlob: Blob | null }> {
  if (typeof createImageBitmap !== 'function') {
    return { width: 0, height: 0, thumbnailBlob: null };
  }

  const bitmap = await createImageBitmap(req.blob);
  try {
    const width = bitmap.width;
    const height = bitmap.height;
    if (typeof OffscreenCanvas === 'undefined') {
      return { width, height, thumbnailBlob: null };
    }

    const maxSide = Math.max(32, req.maxSize || 320);
    const scale = Math.min(1, maxSide / Math.max(1, width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = new OffscreenCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { width, height, thumbnailBlob: null };
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const thumbnailBlob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
    return { width, height, thumbnailBlob };
  } finally {
    bitmap.close();
  }
}

async function handleDecodeImage(
  req: Extract<ImageWorkerRequest, { type: 'decode-image' }>,
): Promise<{ bitmap: ImageBitmap; width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function' || !req.src) {
    return null;
  }

  const blob = await fetchImageBlobWithCorsRetry(req.src, req.useCrossOrigin !== false);
  const isRemote = !req.src.startsWith('blob:') && !req.src.startsWith('data:');
  if (isRemote && blob.size > 0 && blob.size <= 2 * 1024 * 1024) {
    void setCachedImageBlob(req.src, blob, 7);
  }

  let bitmap = await createImageBitmap(blob);
  if (req.maxWidth && req.maxWidth > 0 && bitmap.width > req.maxWidth * 1.15) {
    const targetW = Math.max(1, Math.round(req.maxWidth));
    const targetH = Math.max(1, Math.round((bitmap.height * targetW) / Math.max(1, bitmap.width)));
    try {
      const resized = await createImageBitmap(blob, {
        resizeWidth: targetW,
        resizeHeight: targetH,
        resizeQuality: 'high',
      });
      bitmap.close();
      bitmap = resized;
    } catch {
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(targetW, targetH);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          const resized = canvas.transferToImageBitmap();
          bitmap.close();
          bitmap = resized;
        }
      }
    }
  }

  return { bitmap, width: bitmap.width, height: bitmap.height };
}

function renderAmbientOffscreen(params: {
  cols: number;
  rows: number;
  colors: string[];
  fallbackHex: string;
  blurAmount: number;
  saturationPct: number;
  brightnessPct: number;
  aspectRatio: number;
}): OffscreenCanvas {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas non supportato nel worker.');
  }

  const cols = Math.max(1, Math.floor(params.cols));
  const rows = Math.max(1, Math.floor(params.rows));
  const safeAspect =
    Number.isFinite(params.aspectRatio) && params.aspectRatio > 0 ? params.aspectRatio : 16 / 9;

  const srcCanvas = new OffscreenCanvas(cols, rows);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    throw new Error('Contesto OffscreenCanvas 2D non disponibile.');
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const raw = params.colors[idx] || params.fallbackHex;
      srcCtx.fillStyle = tuneAmbientHex(raw, params.saturationPct, params.brightnessPct);
      srcCtx.fillRect(c, r, 1, 1);
    }
  }

  const outW = safeAspect >= 1 ? 180 : Math.max(48, Math.round(180 * safeAspect));
  const outH = safeAspect >= 1 ? Math.max(48, Math.round(180 / safeAspect)) : 180;
  const outCanvas = new OffscreenCanvas(outW, outH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Contesto OffscreenCanvas output non disponibile.');
  }

  outCtx.fillStyle = params.fallbackHex;
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const blurPx = Math.max(0, Math.min(36, Math.round((params.blurAmount / 100) * 28)));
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

workerScope.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'extract-color') {
      const result = await handleExtractColor(req);
      workerScope.postMessage({ id: req.id, ok: true, result });
      return;
    }
    if (req.type === 'create-thumbnail') {
      const result = await handleCreateThumbnail(req);
      workerScope.postMessage({ id: req.id, ok: true, result });
      return;
    }
    if (req.type === 'decode-image') {
      const result = await handleDecodeImage(req);
      if (result) {
        workerScope.postMessage({ id: req.id, ok: true, result }, [result.bitmap]);
      } else {
        workerScope.postMessage({ id: req.id, ok: true, result: null });
      }
      return;
    }
    if (req.type === 'render-ambient-bg') {
      const outCanvas = renderAmbientOffscreen(req);
      const blob = await outCanvas.convertToBlob({ type: 'image/png' });
      workerScope.postMessage({ id: req.id, ok: true, result: { blob } });
      return;
    }
    if (req.type === 'render-ambient-bitmap') {
      const outCanvas = renderAmbientOffscreen(req);
      const bitmap = outCanvas.transferToImageBitmap();
      workerScope.postMessage({ id: req.id, ok: true, result: { bitmap } }, [bitmap]);
      return;
    }
    workerScope.postMessage({
      id: (req as { id: number }).id,
      ok: false,
      error: 'Tipo richiesta sconosciuto.',
    });
  } catch (err) {
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Errore nel worker immagine.',
    });
  }
};
