import { toBlob } from 'html-to-image';
import type { GridMetrics } from '../domain/layout.ts';
import type { Project } from '../domain/types.ts';
import { renderCollageCanvas2D } from './canvasFallback.ts';

export type ExportEngine = 'dom' | 'canvas2d';

/**
 * Esporta un nodo DOM del collage (montato 1:1 in pixel offscreen con immagini hydrated)
 * in formato esclusivamente PNG lossless (image/png).
 */
async function waitForFonts(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts?.ready) {
    return;
  }
  await Promise.race([
    document.fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export async function exportCollageAsPng(options: {
  engine: ExportEngine;
  node: HTMLElement | null;
  project: Project;
  metrics: GridMetrics;
  hydratedUrls: Record<string, string>;
  scale: number;
  excludedSlotIds?: Set<string>;
  stageWidth?: number;
  stageHeight?: number;
}): Promise<{ blob: Blob; engineUsed: ExportEngine }> {
  const excluded = options.excludedSlotIds ?? new Set<string>();
  const captureW = options.stageWidth ?? options.metrics.canvasWidth;
  const captureH = options.stageHeight ?? options.metrics.canvasHeight;

  await waitForFonts();

  if (options.engine === 'canvas2d' || !options.node) {
    const blob = await renderCollageCanvas2D(
      options.project,
      options.metrics,
      options.hydratedUrls,
      options.scale,
      excluded,
    );
    return { blob, engineUsed: 'canvas2d' };
  }

  try {
    const blob = await toBlob(options.node, {
      cacheBust: false,
      pixelRatio: options.scale,
      width: captureW,
      height: captureH,
      type: 'image/png',
      skipFonts: false,
    });

    if (!blob) {
      throw new Error('toBlob ha restituito un risultato vuoto.');
    }

    return { blob, engineUsed: 'dom' };
  } catch (fontErr) {
    // Retry una volta senza embedding webfont (es. font offline o blocco CORS)
    try {
      const retryBlob = await toBlob(options.node, {
        cacheBust: false,
        pixelRatio: options.scale,
        width: captureW,
        height: captureH,
        type: 'image/png',
        skipFonts: true,
      });

      if (retryBlob) {
        return { blob: retryBlob, engineUsed: 'dom' };
      }
    } catch {
      // Procede con eventuale fallback Canvas 2D
    }

    // Fallback automatico al Canvas 2D se non c'è CSS custom
    const hasCustomCss =
      options.project.globalStyle.customCss.trim().length > 0 ||
      options.project.items.some((i) => i.customCss.trim().length > 0);

    if (!hasCustomCss) {
      const blob = await renderCollageCanvas2D(
        options.project,
        options.metrics,
        options.hydratedUrls,
        options.scale,
        excluded,
      );
      return { blob, engineUsed: 'canvas2d' };
    }

    throw fontErr instanceof Error
      ? fontErr
      : new Error('Esportazione DOM/PNG fallita. Prova il motore Canvas 2D.');
  }
}

export function downloadPngBlob(blob: Blob, projectName: string, width: number, height: number): void {
  const slug = projectName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'collage';

  const filename = `${slug}-${width}x${height}.png`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
