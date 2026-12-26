import {
  computeOutsideCaptionHeightPx,
  resolveLengthPx,
  resolveSlotStyle,
  resolveSpacingPx,
} from './styles.ts';
import type { BoxSpacing, GlobalStyle, GridConfig, SlotItem } from './types.ts';

export interface GridMetrics {
  cols: number;
  rows: number;
  canvasWidth: number;
  canvasHeight: number;
  slotWidth: number;
  slotHeight: number;
  rowHeight: number;
  extraTop: number;
  extraBottom: number;
  outerPaddingPx: BoxSpacing;
  gapXPx: number;
  gapYPx: number;
  gridOffsetX: number;
  gridOffsetY: number;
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

function computeOutsideCaptionBands(
  globalStyle: GlobalStyle,
  visibleItems: SlotItem[],
  slotHeightPx: number,
): { extraTop: number; extraBottom: number } {
  let extraTop = 0;
  let extraBottom = 0;

  if (visibleItems.length === 0) {
    const cap = globalStyle.caption;
    if (cap.enabled && cap.placement === 'outside') {
      const h = computeOutsideCaptionHeightPx(cap, slotHeightPx);
      if (cap.edge === 'top') extraTop = h;
      else extraBottom = h;
    }
    return { extraTop, extraBottom };
  }

  for (const item of visibleItems) {
    const cap = resolveSlotStyle(globalStyle, item.styleOverride, slotHeightPx).caption;
    if (!cap.enabled || cap.placement !== 'outside') continue;
    const h = computeOutsideCaptionHeightPx(cap, slotHeightPx);
    if (cap.edge === 'top') {
      extraTop = Math.max(extraTop, h);
    } else {
      extraBottom = Math.max(extraBottom, h);
    }
  }

  return { extraTop, extraBottom };
}

export function computeGridMetrics(
  grid: GridConfig,
  globalStyle: GlobalStyle,
  itemCount: number,
  items: SlotItem[] = [],
): GridMetrics {
  const slotAr = parseAspectRatio(
    grid.slotAspectRatio,
    grid.slotWidth > 0 && grid.slotHeight > 0 ? grid.slotWidth / grid.slotHeight : 2 / 3,
  );
  const targetCanvasAr =
    Math.max(100, Math.round(grid.canvasWidth)) / Math.max(100, Math.round(grid.canvasHeight));

  let cols = Math.max(1, Math.round(grid.columns));
  let rows = Math.max(1, Math.round(grid.rows));

  if (grid.layoutMode === 'auto') {
    const auto = computeAutoFitGrid(itemCount, targetCanvasAr, slotAr);
    cols = auto.cols;
    rows = auto.rows;
  }

  const totalSlots = cols * rows;
  const visibleItems = items.slice(0, totalSlots);

  const outerPadXSum = globalStyle.outerPadding.left + globalStyle.outerPadding.right;
  const outerPadYSum = globalStyle.outerPadding.top + globalStyle.outerPadding.bottom;
  const gapCountX = Math.max(0, cols - 1);
  const gapCountY = Math.max(0, rows - 1);

  const padXPxConst = globalStyle.outerPaddingUnit === 'px' ? outerPadXSum : 0;
  const padXFactor = globalStyle.outerPaddingUnit === 'pct' ? outerPadXSum / 100 : 0;
  const padYPxConst = globalStyle.outerPaddingUnit === 'px' ? outerPadYSum : 0;
  const padYFactor = globalStyle.outerPaddingUnit === 'pct' ? outerPadYSum / 100 : 0;

  const gapTotalXPxConst = globalStyle.gapUnit === 'px' ? gapCountX * globalStyle.gapX : 0;
  const gapTotalXFactor = globalStyle.gapUnit === 'pct' ? (gapCountX * globalStyle.gapX) / 100 : 0;
  const gapTotalYPxConst = globalStyle.gapUnit === 'px' ? gapCountY * globalStyle.gapY : 0;
  const gapTotalYFactor = globalStyle.gapUnit === 'pct' ? (gapCountY * globalStyle.gapY) / 100 : 0;

  let canvasWidth = Math.max(100, Math.round(grid.canvasWidth));
  let canvasHeight = Math.max(100, Math.round(grid.canvasHeight));
  let slotWidth = Math.max(40, Math.round(grid.slotWidth));
  let slotHeight = Math.max(40, Math.round(grid.slotHeight));
  let outerPaddingPx: BoxSpacing;
  let gapXPx: number;
  let gapYPx: number;
  let extraTop = 0;
  let extraBottom = 0;
  let rowHeight: number;
  let gridOffsetX = 0;
  let gridOffsetY = 0;

  if (grid.sizingMode === 'fixed-slot') {
    slotWidth = Math.max(40, Math.round(grid.slotWidth));
    slotHeight =
      grid.slotAspectRatio === 'auto'
        ? Math.max(40, Math.round(grid.slotHeight))
        : Math.max(40, Math.round(slotWidth / slotAr));
    outerPaddingPx = resolveSpacingPx(
      globalStyle.outerPadding,
      globalStyle.outerPaddingUnit,
      slotHeight,
    );
    gapXPx = resolveLengthPx(globalStyle.gapX, globalStyle.gapUnit, slotHeight);
    gapYPx = resolveLengthPx(globalStyle.gapY, globalStyle.gapUnit, slotHeight);
    const bands = computeOutsideCaptionBands(globalStyle, visibleItems, slotHeight);
    extraTop = bands.extraTop;
    extraBottom = bands.extraBottom;
    rowHeight = slotHeight + extraTop + extraBottom;
    canvasWidth = Math.round(
      outerPaddingPx.left + outerPaddingPx.right + cols * slotWidth + gapCountX * gapXPx,
    );
    canvasHeight = Math.round(
      outerPaddingPx.top + outerPaddingPx.bottom + rows * rowHeight + gapCountY * gapYPx,
    );
  } else if (grid.slotFit === 'keep-ratio') {
    // fixed-canvas + keep-ratio: mantiene SEMPRE canvasWidth × canvasHeight esatti
    // e centra la griglia conservando slotAspectRatio.
    const availW = Math.max(100, canvasWidth - padXPxConst - gapTotalXPxConst);
    const availH = Math.max(100, canvasHeight - padYPxConst - gapTotalYPxConst);
    const hByW = availW / Math.max(0.1, cols * slotAr + padXFactor + gapTotalXFactor);
    const hByH = availH / Math.max(0.1, rows + padYFactor + gapTotalYFactor);
    const slotHeight0 = Math.max(10, Math.floor(Math.min(hByW, hByH)));

    outerPaddingPx = resolveSpacingPx(
      globalStyle.outerPadding,
      globalStyle.outerPaddingUnit,
      slotHeight0,
    );
    gapXPx = resolveLengthPx(globalStyle.gapX, globalStyle.gapUnit, slotHeight0);
    gapYPx = resolveLengthPx(globalStyle.gapY, globalStyle.gapUnit, slotHeight0);
    const bands = computeOutsideCaptionBands(globalStyle, visibleItems, slotHeight0);
    extraTop = bands.extraTop;
    extraBottom = bands.extraBottom;

    // Se ci sono bande didascalia esterne, ricalcola slotHeight affinché le righe stiano nel canvas esatto
    const maxSlotW = Math.max(
      10,
      (canvasWidth - (outerPaddingPx.left + outerPaddingPx.right) - gapCountX * gapXPx) / cols,
    );
    const maxSlotH = Math.max(
      10,
      (canvasHeight - (outerPaddingPx.top + outerPaddingPx.bottom) - gapCountY * gapYPx) / rows -
        extraTop -
        extraBottom,
    );
    const fittedH = Math.max(10, Math.floor(Math.min(maxSlotH, maxSlotW / slotAr)));
    const fittedW = Math.max(10, Math.floor(fittedH * slotAr));

    slotWidth = fittedW;
    slotHeight = fittedH;
    rowHeight = slotHeight + extraTop + extraBottom;

    const innerW = canvasWidth - (outerPaddingPx.left + outerPaddingPx.right);
    const innerH = canvasHeight - (outerPaddingPx.top + outerPaddingPx.bottom);
    const usedW = cols * slotWidth + gapCountX * gapXPx;
    const usedH = rows * rowHeight + gapCountY * gapYPx;
    gridOffsetX = Math.max(0, (innerW - usedW) / 2);
    gridOffsetY = Math.max(0, (innerH - usedH) / 2);
  } else {
    // fixed-canvas + fill: stira le celle per riempire il canvas esatto W × H
    const slotHeight0 = Math.max(
      10,
      Math.round(
        (canvasHeight - padYPxConst - gapTotalYPxConst) /
          Math.max(0.1, rows + padYFactor + gapTotalYFactor),
      ),
    );
    const bands0 = computeOutsideCaptionBands(globalStyle, visibleItems, slotHeight0);
    const outerPadY0 =
      resolveLengthPx(globalStyle.outerPadding.top, globalStyle.outerPaddingUnit, slotHeight0) +
      resolveLengthPx(globalStyle.outerPadding.bottom, globalStyle.outerPaddingUnit, slotHeight0);
    const gapTotalY0 = gapCountY * resolveLengthPx(globalStyle.gapY, globalStyle.gapUnit, slotHeight0);
    const rowHeight0 = Math.max(20, Math.round((canvasHeight - outerPadY0 - gapTotalY0) / rows));
    const slotHeight1 = Math.max(10, rowHeight0 - bands0.extraTop - bands0.extraBottom);

    outerPaddingPx = resolveSpacingPx(
      globalStyle.outerPadding,
      globalStyle.outerPaddingUnit,
      slotHeight1,
    );
    gapXPx = resolveLengthPx(globalStyle.gapX, globalStyle.gapUnit, slotHeight1);
    gapYPx = resolveLengthPx(globalStyle.gapY, globalStyle.gapUnit, slotHeight1);
    const bands = computeOutsideCaptionBands(globalStyle, visibleItems, slotHeight1);
    extraTop = bands.extraTop;
    extraBottom = bands.extraBottom;

    rowHeight = Math.max(
      20,
      Math.round(
        (canvasHeight - (outerPaddingPx.top + outerPaddingPx.bottom) - gapCountY * gapYPx) / rows,
      ),
    );
    slotHeight = Math.max(10, rowHeight - extraTop - extraBottom);
    slotWidth = Math.max(
      10,
      Math.round(
        (canvasWidth - (outerPaddingPx.left + outerPaddingPx.right) - gapCountX * gapXPx) / cols,
      ),
    );

    const innerW = canvasWidth - (outerPaddingPx.left + outerPaddingPx.right);
    const innerH = canvasHeight - (outerPaddingPx.top + outerPaddingPx.bottom);
    const usedW = cols * slotWidth + gapCountX * gapXPx;
    const usedH = rows * rowHeight + gapCountY * gapYPx;
    gridOffsetX = (innerW - usedW) / 2;
    gridOffsetY = (innerH - usedH) / 2;
  }

  const emptySlots = Math.max(0, totalSlots - itemCount);
  const overflowItems = Math.max(0, itemCount - totalSlots);

  return {
    cols,
    rows,
    canvasWidth,
    canvasHeight,
    slotWidth,
    slotHeight,
    rowHeight,
    extraTop,
    extraBottom,
    outerPaddingPx,
    gapXPx,
    gapYPx,
    gridOffsetX,
    gridOffsetY,
    totalSlots,
    emptySlots,
    overflowItems,
    slotAspectRatio: slotWidth / Math.max(1, slotHeight),
  };
}

export function computeLastRowOffsetPx(
  itemCount: number,
  cols: number,
  slotWidth: number,
  gapXPx: number,
  align: 'start' | 'center' | 'end' = 'start',
): { lastRowStartIndex: number; offsetPx: number } {
  const safeCols = Math.max(1, Math.round(cols));
  if (itemCount <= 0 || align === 'start') {
    return { lastRowStartIndex: itemCount, offsetPx: 0 };
  }
  const remainder = itemCount % safeCols;
  if (remainder === 0) {
    return { lastRowStartIndex: itemCount, offsetPx: 0 };
  }
  const missing = safeCols - remainder;
  const shiftUnit = slotWidth + gapXPx;
  const offsetPx = align === 'center' ? (missing * shiftUnit) / 2 : missing * shiftUnit;
  return {
    lastRowStartIndex: itemCount - remainder,
    offsetPx,
  };
}

export const CANVAS_PRESETS: Array<{ label: string; width: number; height: number; ratio: string }> = [
  { label: 'Orizzontale 4K (16:9)', width: 3840, height: 2160, ratio: '16:9' },
  { label: 'Schermo Full HD (16:9)', width: 1920, height: 1080, ratio: '16:9' },
  { label: 'CinemaScope (2.39:1)', width: 3840, height: 1607, ratio: '2.39:1' },
  { label: 'Quadrato (1:1)', width: 2048, height: 2048, ratio: '1:1' },
  { label: 'Post (4:5)', width: 1080, height: 1350, ratio: '4:5' },
  { label: 'Verticale (9:16)', width: 1080, height: 1920, ratio: '9:16' },
  { label: 'Stampa A4', width: 2480, height: 3508, ratio: '210:297' },
  { label: 'Poster (2:3)', width: 2000, height: 3000, ratio: '2:3' },
];
