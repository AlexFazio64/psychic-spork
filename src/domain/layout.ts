import type { GlobalStyle, GridConfig } from './types.ts';

export interface GridMetrics {
  cols: number;
  rows: number;
  canvasWidth: number;
  canvasHeight: number;
  slotWidth: number;
  slotHeight: number;
  totalSlots: number;
  emptySlots: number;
  overflowItems: number;
  slotAspectRatio: number;
}

export function parseAspectRatio(expr: string, fallback = 2 / 3): number {
  const trimmed = expr.trim();
  if (!trimmed || trimmed === 'auto') return fallback;

  const colon = trimmed.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/i);
  if (colon && colon[1] && colon[2]) {
    const w = Number(colon[1]);
    const h = Number(colon[2]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return w / h;
    }
  }

  const single = Number(trimmed);
  if (Number.isFinite(single) && single > 0.1 && single < 20) {
    return single;
  }

  return fallback;
}

/**
 * Calcola automaticamente (cols, rows) ottimali dato il numero di elementi,
 * l'aspect ratio target del collage e quello del singolo slot.
 */
export function computeAutoFitGrid(
  itemCount: number,
  targetCanvasAr: number,
  slotAr: number,
): { cols: number; rows: number } {
  const n = Math.max(1, itemCount);
  const safeTarget = Number.isFinite(targetCanvasAr) && targetCanvasAr > 0 ? targetCanvasAr : 16 / 9;
  const safeSlot = Number.isFinite(slotAr) && slotAr > 0 ? slotAr : 2 / 3;

  let bestCols = 1;
  let bestRows = n;
  let bestCost = Number.POSITIVE_INFINITY;

  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const actualAr = (cols * safeSlot) / rows;
    const arPenalty = Math.abs(Math.log(actualAr / safeTarget));
    const emptySlots = cols * rows - n;
    const emptyRatio = emptySlots / (cols * rows);
    const cost = arPenalty * 1.6 + emptyRatio * 0.9;

    if (cost < bestCost) {
      bestCost = cost;
      bestCols = cols;
      bestRows = rows;
    }
  }

  return { cols: bestCols, rows: bestRows };
}

export function computeGridMetrics(
  grid: GridConfig,
  globalStyle: GlobalStyle,
  itemCount: number,
): GridMetrics {
  const padX = globalStyle.outerPadding.left + globalStyle.outerPadding.right;
  const padY = globalStyle.outerPadding.top + globalStyle.outerPadding.bottom;
  const slotAr = parseAspectRatio(
    grid.slotAspectRatio,
    grid.slotWidth > 0 && grid.slotHeight > 0 ? grid.slotWidth / grid.slotHeight : 2 / 3,
  );
  const targetCanvasAr = parseAspectRatio(
    grid.targetAspectRatio,
    grid.canvasWidth / Math.max(1, grid.canvasHeight),
  );

  let cols = Math.max(1, Math.round(grid.columns));
  let rows = Math.max(1, Math.round(grid.rows));

  if (grid.sizingMode === 'auto-fit') {
    const auto = computeAutoFitGrid(itemCount, targetCanvasAr, slotAr);
    cols = auto.cols;
    rows = auto.rows;
  }

  const gapTotalX = Math.max(0, cols - 1) * globalStyle.gapX;
  const gapTotalY = Math.max(0, rows - 1) * globalStyle.gapY;

  let canvasWidth = Math.max(100, Math.round(grid.canvasWidth));
  let canvasHeight = Math.max(100, Math.round(grid.canvasHeight));
  let slotWidth = Math.max(40, Math.round(grid.slotWidth));
  let slotHeight = Math.max(40, Math.round(grid.slotHeight));

  if (grid.sizingMode === 'fixed-canvas') {
    slotWidth = Math.max(10, Math.round((canvasWidth - padX - gapTotalX) / cols));
    slotHeight = Math.max(10, Math.round((canvasHeight - padY - gapTotalY) / rows));
  } else if (grid.sizingMode === 'fixed-slot') {
    slotWidth = Math.max(40, Math.round(grid.slotWidth));
    slotHeight =
      grid.slotAspectRatio === 'auto'
        ? Math.max(40, Math.round(grid.slotHeight))
        : Math.max(40, Math.round(slotWidth / slotAr));
    canvasWidth = Math.round(padX + cols * slotWidth + gapTotalX);
    canvasHeight = Math.round(padY + rows * slotHeight + gapTotalY);
  } else {
    // auto-fit: adatta le celle nel target canvas se possibile mantenendo proporzioni slot nitide
    const availW = Math.max(100, canvasWidth - padX - gapTotalX);
    const availH = Math.max(100, canvasHeight - padY - gapTotalY);
    const widthByW = availW / cols;
    const widthByH = (availH / rows) * slotAr;
    const computedSlotW = Math.max(40, Math.floor(Math.min(widthByW, widthByH)));
    slotWidth = computedSlotW;
    slotHeight = Math.max(40, Math.round(computedSlotW / slotAr));
    canvasWidth = Math.round(padX + cols * slotWidth + gapTotalX);
    canvasHeight = Math.round(padY + rows * slotHeight + gapTotalY);
  }

  const totalSlots = cols * rows;
  const emptySlots = Math.max(0, totalSlots - itemCount);
  const overflowItems = Math.max(0, itemCount - totalSlots);

  return {
    cols,
    rows,
    canvasWidth,
    canvasHeight,
    slotWidth,
    slotHeight,
    totalSlots,
    emptySlots,
    overflowItems,
    slotAspectRatio: slotWidth / Math.max(1, slotHeight),
  };
}

export const CANVAS_PRESETS: Array<{ label: string; width: number; height: number; ratio: string }> = [
  { label: '4K Landscape (16:9)', width: 3840, height: 2160, ratio: '16:9' },
  { label: 'Full HD (16:9)', width: 1920, height: 1080, ratio: '16:9' },
  { label: 'Square 2K (1:1)', width: 2048, height: 2048, ratio: '1:1' },
  { label: 'Story / Phone (9:16)', width: 1080, height: 1920, ratio: '9:16' },
  { label: 'Poster A4 300 DPI', width: 2480, height: 3508, ratio: '210:297' },
  { label: 'Poster 2:3 (2000×3000)', width: 2000, height: 3000, ratio: '2:3' },
];
