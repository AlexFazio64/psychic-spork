import {
  computeCanvasAffineMatrix,
  computeTransformedSize,
  hasActiveCanvasTransform,
  type CanvasTransform,
} from '../domain/transform.ts';
import type { SlotItem } from '../domain/types.ts';

export interface RelativeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ExportStageGeometry {
  stageWidth: number;
  stageHeight: number;
  offsetX: number;
  offsetY: number;
}

const TRANSFORM_CSS_RE =
  /\b(transform|rotate3d|rotateX|rotateY|rotateZ|rotate|perspective|skewX|skewY|skew|scale3d|scale|translate3d|translateZ)\s*[:(]/i;

/**
 * Rileva se il progetto usa una trasformazione nativa o rotazioni per-slot
 * che possono uscire dal rettangolo canvas originale.
 */
export function hasPotentialOverflowTransform(
  globalCustomCss: string,
  items: readonly SlotItem[],
  transform?: CanvasTransform | null,
): boolean {
  if (hasActiveCanvasTransform(transform)) return true;
  if (TRANSFORM_CSS_RE.test(globalCustomCss)) return true;
  for (const item of items) {
    if ((item.styleOverride.rotation ?? 0) !== 0) return true;
    if (TRANSFORM_CSS_RE.test(item.customCss)) return true;
  }
  return false;
}

/**
 * Calcola le dimensioni esatte e centrate del canvas di export per trasformazioni
 * affini/isometriche e bleed extra, senza unire il rettangolo originale non ruotato (#61).
 */
export function computeExportStageGeometry(options: {
  canvasWidth: number;
  canvasHeight: number;
  enabled: boolean;
  bleedPx: number;
  measuredBounds?: RelativeBounds | null;
  transform?: CanvasTransform | null;
}): ExportStageGeometry {
  const baseW = Math.max(1, Math.round(options.canvasWidth));
  const baseH = Math.max(1, Math.round(options.canvasHeight));

  if (!options.enabled) {
    return { stageWidth: baseW, stageHeight: baseH, offsetX: 0, offsetY: 0 };
  }

  const bleed = Math.max(0, Math.round(options.bleedPx));
  const bounds = options.measuredBounds;

  if (
    bounds &&
    Number.isFinite(bounds.minX) &&
    Number.isFinite(bounds.minY) &&
    Number.isFinite(bounds.maxX) &&
    Number.isFinite(bounds.maxY)
  ) {
    const contentW = Math.max(1, bounds.maxX - bounds.minX);
    const contentH = Math.max(1, bounds.maxY - bounds.minY);
    return {
      stageWidth: Math.ceil(contentW + bleed * 2),
      stageHeight: Math.ceil(contentH + bleed * 2),
      offsetX: Math.round(-bounds.minX + bleed),
      offsetY: Math.round(-bounds.minY + bleed),
    };
  }

  if (options.transform && hasActiveCanvasTransform(options.transform)) {
    const m = computeCanvasAffineMatrix(options.transform);
    const transformed = computeTransformedSize(baseW, baseH, m);
    const stageWidth = Math.ceil(transformed.width + bleed * 2);
    const stageHeight = Math.ceil(transformed.height + bleed * 2);
    return {
      stageWidth,
      stageHeight,
      offsetX: Math.round((stageWidth - baseW) / 2),
      offsetY: Math.round((stageHeight - baseH) / 2),
    };
  }

  return {
    stageWidth: baseW + bleed * 2,
    stageHeight: baseH + bleed * 2,
    offsetX: bleed,
    offsetY: bleed,
  };
}
