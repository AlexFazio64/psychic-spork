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
 * Rileva in modo leggero se il progetto usa trasformazioni CSS 2D/3D
 * o rotazioni per-slot che possono uscire dal rettangolo canvas originale.
 */
export function hasPotentialOverflowTransform(
  globalCustomCss: string,
  items: readonly SlotItem[],
): boolean {
  if (TRANSFORM_CSS_RE.test(globalCustomCss)) return true;
  for (const item of items) {
    if ((item.styleOverride.rotation ?? 0) !== 0) return true;
    if (TRANSFORM_CSS_RE.test(item.customCss)) return true;
  }
  return false;
}

/**
 * Calcola le dimensioni del contenitore di export (stage) e l'offset interno
 * della radice `.collage-root` così che bleed e proiezioni 3D non vengano tagliati.
 */
export function computeExportStageGeometry(options: {
  canvasWidth: number;
  canvasHeight: number;
  enabled: boolean;
  bleedPx: number;
  measuredBounds?: RelativeBounds | null;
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
    const contentMinX = Math.min(0, bounds.minX);
    const contentMinY = Math.min(0, bounds.minY);
    const contentMaxX = Math.max(baseW, bounds.maxX);
    const contentMaxY = Math.max(baseH, bounds.maxY);

    return {
      stageWidth: Math.max(baseW, Math.ceil(contentMaxX - contentMinX + bleed * 2)),
      stageHeight: Math.max(baseH, Math.ceil(contentMaxY - contentMinY + bleed * 2)),
      offsetX: Math.round(-contentMinX + bleed),
      offsetY: Math.round(-contentMinY + bleed),
    };
  }

  return {
    stageWidth: baseW + bleed * 2,
    stageHeight: baseH + bleed * 2,
    offsetX: bleed,
    offsetY: bleed,
  };
}
