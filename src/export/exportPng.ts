import type { GridMetrics } from '../domain/layout.ts';
import type { Project } from '../domain/types.ts';
import { renderCollageCanvas2D, type ExportFormat } from './canvasFallback.ts';

export type { ExportFormat };

async function waitForFonts(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts?.ready) {
    return;
  }
  await Promise.race([
    document.fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * Esporta il collage utilizzando esclusivamente il motore GPU Canvas 2D condiviso
 * con la preview (PNG lossless, WebP o JPEG).
 */
export async function exportCollageAsImage(options: {
  project: Project;
  metrics: GridMetrics;
  hydratedUrls: Record<string, string>;
  scale: number;
  excludedSlotIds?: Set<string>;
  bleedEnabled?: boolean;
  bleedPx?: number;
  format?: ExportFormat;
  quality?: number;
}): Promise<{ blob: Blob; width: number; height: number; format: ExportFormat }> {
  const excluded = options.excludedSlotIds ?? new Set<string>();
  const format = options.format ?? 'png';

  await waitForFonts();

  const { blob, width, height } = await renderCollageCanvas2D(
    options.project,
    options.metrics,
    options.hydratedUrls,
    options.scale,
    excluded,
    {
      bleedEnabled: options.bleedEnabled,
      bleedPx: options.bleedPx,
      format,
      quality: options.quality,
    },
  );

  return { blob, width, height, format };
}

export function downloadExportBlob(
  blob: Blob,
  projectName: string,
  width: number,
  height: number,
  format: ExportFormat = 'png',
): void {
  const slug =
    projectName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'collage';

  const ext = format === 'jpeg' ? 'jpg' : format;
  const filename = `${slug}-${width}x${height}.${ext}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
