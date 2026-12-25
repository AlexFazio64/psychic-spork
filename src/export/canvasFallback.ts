import { buildAmbientColorGrid, tuneAmbientHex } from '../domain/colorSort.ts';
import type { GridMetrics } from '../domain/layout.ts';
import { computeCanvasAffineMatrix, isIdentityAffine } from '../domain/transform.ts';
import type { Project } from '../domain/types.ts';
import {
  renderCollageScene,
  type AnyCanvas2DContext,
  type DrawableSource,
} from '../rendering/canvasScene.ts';
import { extractDominantColorsBatch } from '../workers/imageWorkerClient.ts';
import { computeExportStageGeometry } from './overscan.ts';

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

export type ExportFormat = 'png' | 'webp' | 'jpeg';

/**
 * Motore unico Canvas 2D ad alte prestazioni per l'export PNG/WebP/JPEG.
 * Condivide renderCollageScene e la trasformazione affine con la preview GPU.
 */
export async function renderCollageCanvas2D(
  project: Project,
  metrics: GridMetrics,
  hydratedUrls: Record<string, string>,
  scale: number,
  excludedSlotIds: Set<string> = new Set(),
  options?: {
    bleedEnabled?: boolean;
    bleedPx?: number;
    format?: ExportFormat;
    quality?: number;
  },
): Promise<{ blob: Blob; width: number; height: number }> {
  const format = options?.format ?? 'png';
  const quality = options?.quality ?? 0.92;
  const affine = computeCanvasAffineMatrix(project.globalStyle.transform);
  const hasTransform = !isIdentityAffine(affine);
  const useOverscan = Boolean(options?.bleedEnabled || hasTransform);
  const stageGeom = computeExportStageGeometry({
    canvasWidth: metrics.canvasWidth,
    canvasHeight: metrics.canvasHeight,
    enabled: useOverscan,
    bleedPx: options?.bleedEnabled ? (options?.bleedPx ?? 0) : 0,
    transform: project.globalStyle.transform,
  });

  const outW = Math.max(1, Math.round(stageGeom.stageWidth * scale));
  const outH = Math.max(1, Math.round(stageGeom.stageHeight * scale));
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

  ctx.save();
  if (format === 'jpeg') {
    ctx.fillStyle = project.globalStyle.background.color || '#101012';
    ctx.fillRect(0, 0, outW, outH);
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

  // Centra esattamente la griglia trasformata nello stage senza spazio vuoto residuo (#61)
  ctx.translate(stageGeom.stageWidth / 2, stageGeom.stageHeight / 2);
  if (hasTransform) {
    ctx.transform(affine.a, affine.b, affine.c, affine.d, 0, 0);
  }
  ctx.translate(-metrics.canvasWidth / 2, -metrics.canvasHeight / 2);

  renderCollageScene(ctx, project, metrics, {
    getSlotImage: (slotId) => loadedImages.get(slotId) ?? null,
    ambientImage,
    interactive: false,
    excludedSlotIds,
  });
  ctx.restore();

  const mimeType =
    format === 'webp' ? 'image/webp' : format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const blobOpts = format === 'png' ? { type: mimeType } : { type: mimeType, quality };

  const blob = offscreenCanvas
    ? await offscreenCanvas.convertToBlob(blobOpts)
    : await new Promise<Blob>((resolve, reject) => {
        domCanvas!.toBlob(
          (b) => {
            if (!b) {
              reject(new Error(`Impossibile generare il file ${format.toUpperCase()} dal Canvas 2D.`));
              return;
            }
            resolve(b);
          },
          mimeType,
          format === 'png' ? undefined : quality,
        );
      });

  return { blob, width: outW, height: outH };
}
