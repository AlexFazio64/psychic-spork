import {
  computeDominantColorFromPixels,
  tuneAmbientHex,
  type DominantColor,
} from '../domain/colorSort.ts';

export type ImageWorkerRequest =
  | {
      id: number;
      type: 'extract-color';
      src?: string;
      blob?: Blob;
      useCrossOrigin?: boolean;
    }
  | {
      id: number;
      type: 'create-thumbnail';
      blob: Blob;
      maxSize: number;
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
    };

export type ImageWorkerResponse =
  | { id: number; ok: true; result: DominantColor | null }
  | {
      id: number;
      ok: true;
      result: { width: number; height: number; thumbnailBlob: Blob | null };
    }
  | { id: number; ok: true; result: { blob: Blob } }
  | { id: number; ok: false; error: string };

interface MinimalWorkerScope {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null;
  postMessage: (message: ImageWorkerResponse) => void;
}

const workerScope = self as unknown as MinimalWorkerScope;

async function handleExtractColor(
  req: Extract<ImageWorkerRequest, { type: 'extract-color' }>,
): Promise<DominantColor | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    return null;
  }

  let blob = req.blob;
  if (!blob) {
    if (!req.src) return null;
    const isLocalUrl = req.src.startsWith('blob:') || req.src.startsWith('data:');
    const response = await fetch(
      req.src,
      isLocalUrl
        ? undefined
        : {
            mode: req.useCrossOrigin === false ? 'no-cors' : 'cors',
            credentials: 'omit',
          },
    );
    if (!response.ok) return null;
    blob = await response.blob();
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
    return computeDominantColorFromPixels(data);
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

async function handleRenderAmbientBg(
  req: Extract<ImageWorkerRequest, { type: 'render-ambient-bg' }>,
): Promise<{ blob: Blob }> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas non supportato nel worker.');
  }

  const cols = Math.max(1, Math.floor(req.cols));
  const rows = Math.max(1, Math.floor(req.rows));
  const safeAspect =
    Number.isFinite(req.aspectRatio) && req.aspectRatio > 0 ? req.aspectRatio : 16 / 9;

  // Piccolo canvas intermedio cols x rows per un upscaling bilineare ultra-rapido
  const srcCanvas = new OffscreenCanvas(cols, rows);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    throw new Error('Contesto OffscreenCanvas 2D non disponibile.');
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const raw = req.colors[idx] || req.fallbackHex;
      srcCtx.fillStyle = tuneAmbientHex(raw, req.saturationPct, req.brightnessPct);
      srcCtx.fillRect(c, r, 1, 1);
    }
  }

  const outW = safeAspect >= 1 ? 160 : Math.max(48, Math.round(160 * safeAspect));
  const outH = safeAspect >= 1 ? Math.max(48, Math.round(160 / safeAspect)) : 160;
  const outCanvas = new OffscreenCanvas(outW, outH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Contesto OffscreenCanvas output non disponibile.');
  }

  outCtx.fillStyle = req.fallbackHex;
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const blurPx = Math.max(0, Math.min(36, Math.round((req.blurAmount / 100) * 28)));
  if (blurPx > 0 && 'filter' in outCtx) {
    outCtx.filter = `blur(${blurPx}px)`;
    // Overscan interno per evitare bordi scuri dovuti al kernel di blur
    const pad = blurPx * 1.4;
    outCtx.drawImage(srcCanvas, -pad, -pad, outW + pad * 2, outH + pad * 2);
    outCtx.filter = 'none';
  } else {
    outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
  }

  const blob = await outCanvas.convertToBlob({ type: 'image/png' });
  return { blob };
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
    if (req.type === 'render-ambient-bg') {
      const result = await handleRenderAmbientBg(req);
      workerScope.postMessage({ id: req.id, ok: true, result });
      return;
    }
    workerScope.postMessage({ id: (req as { id: number }).id, ok: false, error: 'Tipo richiesta sconosciuto.' });
  } catch (err) {
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Errore nel worker immagine.',
    });
  }
};
