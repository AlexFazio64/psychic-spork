import { buildAmbientColorGrid, tuneAmbientHex } from '../domain/colorSort.ts';
import type { GridMetrics } from '../domain/layout.ts';
import type { Project } from '../domain/types.ts';
import {
  renderCollageScene,
  type AnyCanvas2DContext,
  type DrawableSource,
} from '../rendering/canvasScene.ts';
import { extractDominantColorsBatch } from '../workers/imageWorkerClient.ts';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Errore caricamento immagine su Canvas.'));
    img.src = src;
  });
}

async function buildAmbientCanvasSource(
  project: Project,
  metrics: GridMetrics,
  hydratedUrls: Record<string, string>,
): Promise<HTMLCanvasElement | null> {
  const bg = project.globalStyle.background;
  const fallbackHex = bg.color || '#101012';
  const visibleItems = project.items.slice(0, metrics.totalSlots);
  const entries: Array<{ slotId: string; src: string; isLocal?: boolean }> = [];
  for (const item of visibleItems) {
    const src = hydratedUrls[item.slotId];
    if (src) entries.push({ slotId: item.slotId, src, isLocal: true });
  }
  const colorResults = await extractDominantColorsBatch(
    entries,
    4,
    bg.ambientAlgorithm ?? 'balanced',
  );
  const hexMap: Record<string, string | null> = {};
  for (const [slotId, info] of Object.entries(colorResults)) {
    hexMap[slotId] = info ? info.hex : null;
  }
  const rawGrid = buildAmbientColorGrid(
    visibleItems.map((i) => i.slotId),
    metrics.cols,
    metrics.rows,
    hexMap,
    fallbackHex,
  );

  const sat = bg.ambientSaturation ?? 120;
  const bri = bg.ambientBrightness ?? 55;
  const blurAmount = bg.ambientBlur ?? 65;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = Math.max(1, metrics.cols);
  srcCanvas.height = Math.max(1, metrics.rows);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  for (let r = 0; r < metrics.rows; r++) {
    for (let c = 0; c < metrics.cols; c++) {
      const idx = r * metrics.cols + c;
      const raw = rawGrid[idx] || fallbackHex;
      srcCtx.fillStyle = tuneAmbientHex(raw, sat, bri);
      srcCtx.fillRect(c, r, 1, 1);
    }
  }

  const aspect = metrics.canvasWidth / Math.max(1, metrics.canvasHeight);
  const outW = aspect >= 1 ? 320 : Math.max(64, Math.round(320 * aspect));
  const outH = aspect >= 1 ? Math.max(64, Math.round(320 / aspect)) : 320;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return srcCanvas;

  outCtx.fillStyle = fallbackHex;
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  const blurPx = Math.max(0, Math.min(48, Math.round((blurAmount / 100) * 42)));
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

/**
 * Fallback Canvas 2D ad alte prestazioni per l'export PNG lossless.
 * Condivide il motore di disegno renderCollageScene con la preview GPU.
 */
export async function renderCollageCanvas2D(
  project: Project,
  metrics: GridMetrics,
  hydratedUrls: Record<string, string>,
  scale: number,
  excludedSlotIds: Set<string> = new Set(),
): Promise<Blob> {
  const outW = Math.round(metrics.canvasWidth * scale);
  const outH = Math.round(metrics.canvasHeight * scale);
  const useOffscreen =
    typeof OffscreenCanvas !== 'undefined' &&
    typeof OffscreenCanvas.prototype.convertToBlob === 'function';
  const offscreenCanvas = useOffscreen ? new OffscreenCanvas(outW, outH) : null;
  const domCanvas = useOffscreen ? null : document.createElement('canvas');
  if (domCanvas) {
    domCanvas.width = outW;
    domCanvas.height = outH;
  }

  const ctx: AnyCanvas2DContext | null = offscreenCanvas
    ? offscreenCanvas.getContext('2d')
    : domCanvas!.getContext('2d');
  if (!ctx) {
    throw new Error('Contesto Canvas 2D non disponibile.');
  }

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const visibleItems = project.items.slice(0, metrics.totalSlots);
  const loadedImages = new Map<string, DrawableSource>();
  await Promise.all(
    visibleItems.map(async (item) => {
      if (excludedSlotIds.has(item.slotId)) return;
      const dataUrl = hydratedUrls[item.slotId];
      if (!dataUrl) return;
      try {
        const img = await loadImage(dataUrl);
        loadedImages.set(item.slotId, img);
      } catch {
        // Skip broken image draw
      }
    }),
  );

  const ambientImage =
    project.globalStyle.background.type === 'ambient-blur'
      ? await buildAmbientCanvasSource(project, metrics, hydratedUrls)
      : null;

  renderCollageScene(ctx, project, metrics, {
    getSlotImage: (slotId) => loadedImages.get(slotId) ?? null,
    ambientImage,
    interactive: false,
    excludedSlotIds,
  });

  if (offscreenCanvas) {
    return offscreenCanvas.convertToBlob({ type: 'image/png' });
  }

  return new Promise<Blob>((resolve, reject) => {
    domCanvas!.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Impossibile generare il PNG dal Canvas 2D.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
