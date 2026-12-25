import { computeLastRowOffsetPx, type GridMetrics } from '../domain/layout.ts';
import { resolveSlotStyle } from '../domain/styles.ts';
import {
  applyAffine,
  IDENTITY_AFFINE,
  invertAffine,
  isIdentityAffine,
  type Affine2D,
} from '../domain/transform.ts';
import type { Project } from '../domain/types.ts';

export interface CanvasBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface SlotGeometry {
  slotId: string;
  itemIndex: number;
  col: number;
  row: number;
  cellX: number;
  cellY: number;
  cellW: number;
  cellH: number;
  slotX: number;
  slotY: number;
  slotW: number;
  slotH: number;
  cx: number;
  cy: number;
  rotationDeg: number;
  aabb: CanvasBounds;
}

const SHADOW_CULL_MARGIN_PX = 48;

export function computeSlotAabb(
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  cx: number,
  cy: number,
  rotationDeg: number,
  marginPx = SHADOW_CULL_MARGIN_PX,
): CanvasBounds {
  if (rotationDeg === 0) {
    return {
      minX: cellX - marginPx,
      minY: cellY - marginPx,
      maxX: cellX + cellW + marginPx,
      maxY: cellY + cellH + marginPx,
    };
  }

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Point2D[] = [
    { x: cellX - cx, y: cellY - cy },
    { x: cellX + cellW - cx, y: cellY - cy },
    { x: cellX + cellW - cx, y: cellY + cellH - cy },
    { x: cellX - cx, y: cellY + cellH - cy },
  ];

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const pt of corners) {
    const rx = cx + pt.x * cos - pt.y * sin;
    const ry = cy + pt.x * sin + pt.y * cos;
    if (rx < minX) minX = rx;
    if (ry < minY) minY = ry;
    if (rx > maxX) maxX = rx;
    if (ry > maxY) maxY = ry;
  }

  return {
    minX: minX - marginPx,
    minY: minY - marginPx,
    maxX: maxX + marginPx,
    maxY: maxY + marginPx,
  };
}

export function computeSlotGeometries(
  project: Project,
  metrics: GridMetrics,
  excludedSlotIds?: Set<string>,
): SlotGeometry[] {
  const visibleItems = project.items.slice(0, metrics.totalSlots);
  const { lastRowStartIndex, offsetPx: lastRowOffsetPx } = computeLastRowOffsetPx(
    visibleItems.length,
    metrics.cols,
    metrics.slotWidth,
    metrics.gapXPx,
    project.grid.lastRowAlign ?? 'start',
  );
  const padL = metrics.outerPaddingPx.left + metrics.gridOffsetX;
  const padT = metrics.outerPaddingPx.top + metrics.gridOffsetY;
  const out: SlotGeometry[] = [];

  for (let i = 0; i < visibleItems.length; i++) {
    const item = visibleItems[i];
    if (!item || excludedSlotIds?.has(item.slotId)) continue;

    const col = i % metrics.cols;
    const row = Math.floor(i / metrics.cols);
    const rowShift = i >= lastRowStartIndex ? lastRowOffsetPx : 0;
    const cellX = padL + col * (metrics.slotWidth + metrics.gapXPx) + rowShift;
    const cellY = padT + row * (metrics.rowHeight + metrics.gapYPx);
    const slotW = metrics.slotWidth;
    const slotH = metrics.slotHeight;
    const cellH = metrics.rowHeight;
    const slotX = cellX;
    const slotY = cellY + metrics.extraTop;
    const cx = cellX + slotW / 2;
    const cy = cellY + cellH / 2;
    const rotationDeg = resolveSlotStyle(
      project.globalStyle,
      item.styleOverride,
      metrics.slotHeight,
    ).rotation;

    out.push({
      slotId: item.slotId,
      itemIndex: i,
      col,
      row,
      cellX,
      cellY,
      cellW: slotW,
      cellH,
      slotX,
      slotY,
      slotW,
      slotH,
      cx,
      cy,
      rotationDeg,
      aabb: computeSlotAabb(cellX, cellY, slotW, cellH, cx, cy, rotationDeg),
    });
  }

  return out;
}

export function screenToCanvasPoint(
  stageX: number,
  stageY: number,
  stageW: number,
  stageH: number,
  canvasW: number,
  canvasH: number,
  pan: Point2D,
  scale: number,
  affine: Affine2D = IDENTITY_AFFINE,
): Point2D {
  const safeScale = Math.max(0.001, scale);
  const dx = (stageX - (stageW / 2 + pan.x)) / safeScale;
  const dy = (stageY - (stageH / 2 + pan.y)) / safeScale;
  if (isIdentityAffine(affine)) {
    return {
      x: canvasW / 2 + dx,
      y: canvasH / 2 + dy,
    };
  }
  const inv = invertAffine(affine, dx, dy);
  if (!inv) {
    return { x: Number.NaN, y: Number.NaN };
  }
  return {
    x: canvasW / 2 + inv.x,
    y: canvasH / 2 + inv.y,
  };
}

export function canvasToScreenPoint(
  canvasX: number,
  canvasY: number,
  stageW: number,
  stageH: number,
  canvasW: number,
  canvasH: number,
  pan: Point2D,
  scale: number,
  affine: Affine2D = IDENTITY_AFFINE,
): Point2D {
  const rel = isIdentityAffine(affine)
    ? { x: canvasX - canvasW / 2, y: canvasY - canvasH / 2 }
    : applyAffine(affine, canvasX - canvasW / 2, canvasY - canvasH / 2);
  return {
    x: stageW / 2 + pan.x + rel.x * scale,
    y: stageH / 2 + pan.y + rel.y * scale,
  };
}

export function computeVisibleCanvasBounds(
  stageW: number,
  stageH: number,
  canvasW: number,
  canvasH: number,
  pan: Point2D,
  scale: number,
  marginCanvasPx = 80,
  affine: Affine2D = IDENTITY_AFFINE,
): CanvasBounds {
  const corners = [
    screenToCanvasPoint(0, 0, stageW, stageH, canvasW, canvasH, pan, scale, affine),
    screenToCanvasPoint(stageW, 0, stageW, stageH, canvasW, canvasH, pan, scale, affine),
    screenToCanvasPoint(stageW, stageH, stageW, stageH, canvasW, canvasH, pan, scale, affine),
    screenToCanvasPoint(0, stageH, stageW, stageH, canvasW, canvasH, pan, scale, affine),
  ];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const pt of corners) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: canvasW, maxY: canvasH };
  }
  return {
    minX: minX - marginCanvasPx,
    minY: minY - marginCanvasPx,
    maxX: maxX + marginCanvasPx,
    maxY: maxY + marginCanvasPx,
  };
}

export function intersectsBounds(a: CanvasBounds, b: CanvasBounds): boolean {
  return a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY;
}

function pointInSlotGeometry(canvasX: number, canvasY: number, geom: SlotGeometry): boolean {
  let px = canvasX;
  let py = canvasY;
  if (geom.rotationDeg !== 0) {
    const rad = (-geom.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = canvasX - geom.cx;
    const dy = canvasY - geom.cy;
    px = geom.cx + dx * cos - dy * sin;
    py = geom.cy + dx * sin + dy * cos;
  }
  return (
    px >= geom.slotX &&
    px <= geom.slotX + geom.slotW &&
    py >= geom.slotY &&
    py <= geom.slotY + geom.slotH
  );
}

export function hitTestSlot(
  canvasX: number,
  canvasY: number,
  geometries: SlotGeometry[],
  selectedSlotId?: string | null,
): string | null {
  if (selectedSlotId) {
    const selected = geometries.find((g) => g.slotId === selectedSlotId);
    if (selected && pointInSlotGeometry(canvasX, canvasY, selected)) {
      return selected.slotId;
    }
  }

  for (let i = geometries.length - 1; i >= 0; i--) {
    const geom = geometries[i];
    if (!geom) continue;
    if (pointInSlotGeometry(canvasX, canvasY, geom)) {
      return geom.slotId;
    }
  }
  return null;
}
