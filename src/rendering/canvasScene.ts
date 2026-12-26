import { computeLastRowOffsetPx, type GridMetrics } from '../domain/layout.ts';
import { getEmptyPosterVariant } from '../storage/emptyPosterIcons.ts';
import {
  borderColorToCss,
  captionFontFamilyToCss,
  captionFontWeightToCss,
  formatCaptionLabel,
  formatYearBadgeText,
  getYearBadgeAlignment,
  hexToRgba,
  resolveRadiusPx,
  resolveSlotStyle,
  type ResolvedSlotStyle,
} from '../domain/styles.ts';
import type {
  BackgroundStyle,
  CaptionStyle,
  Project,
  ShadowPreset,
  SlotItem,
} from '../domain/types.ts';
import {
  computeSlotGeometries,
  intersectsBounds,
  type CanvasBounds,
  type SlotGeometry,
} from './hitTest.ts';

export type AnyCanvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type DrawableSource = CanvasImageSource & {
  width?: number;
  height?: number;
  naturalWidth?: number;
  naturalHeight?: number;
};

export interface CanvasSceneDrawOptions {
  getSlotImage: (slotId: string, item: SlotItem) => DrawableSource | null;
  geometries?: SlotGeometry[];
  visibleBounds?: CanvasBounds;
  ambientImage?: DrawableSource | null;
  interactive?: boolean;
  showCheckerboard?: boolean;
  selectedSlotId?: string | null;
  hoveredSlotId?: string | null;
  focusMode?: 'off' | 'dim' | 'blur';
  skipSelectedOverlay?: boolean;
  overlayScale?: number;
  excludedSlotIds?: Set<string>;
}

function getSourceDimensions(src: DrawableSource): { width: number; height: number } {
  const natW = typeof src.naturalWidth === 'number' && src.naturalWidth > 0 ? src.naturalWidth : 0;
  const natH =
    typeof src.naturalHeight === 'number' && src.naturalHeight > 0 ? src.naturalHeight : 0;
  if (natW > 0 && natH > 0) return { width: natW, height: natH };
  const w = typeof src.width === 'number' && src.width > 0 ? src.width : 0;
  const h = typeof src.height === 'number' && src.height > 0 ? src.height : 0;
  return { width: w, height: h };
}

export function applySlotShadow(ctx: AnyCanvas2DContext, preset: ShadowPreset): boolean {
  switch (preset) {
    case 'soft':
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 8;
      return true;
    case 'medium':
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 14;
      return true;
    case 'dramatic':
      ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
      ctx.shadowBlur = 58;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 22;
      return true;
    case 'float':
      ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
      ctx.shadowBlur = 66;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 26;
      return true;
    case 'sharp':
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 6;
      return true;
    case 'glow':
      ctx.shadowColor = 'rgba(255, 255, 255, 0.22)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      return true;
    case 'inset':
    case 'none':
    default:
      return false;
  }
}

export function drawCheckerboard(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  cellSize = 24,
): void {
  const safeCell = Math.max(8, cellSize);
  ctx.save();
  ctx.fillStyle = '#18181c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#242429';
  const startCol = Math.floor(x / safeCell);
  const endCol = Math.ceil((x + w) / safeCell);
  const startRow = Math.floor(y / safeCell);
  const endRow = Math.ceil((y + h) / safeCell);
  for (let r = startRow; r < endRow; r++) {
    for (let c = startCol; c < endCol; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillRect(c * safeCell, r * safeCell, safeCell, safeCell);
      }
    }
  }
  ctx.restore();
}

export function drawAmbientImage(
  ctx: AnyCanvas2DContext,
  ambientImage: DrawableSource | null | undefined,
  fallbackHex: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = fallbackHex;
  ctx.fillRect(x, y, w, h);
  if (!ambientImage) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(ambientImage, x, y, w, h);
  ctx.restore();
}

export function fillBackground(
  ctx: AnyCanvas2DContext,
  bg: BackgroundStyle,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (bg.type === 'transparent') return;

  if (bg.type === 'linear-gradient') {
    const rad = ((bg.gradientAngle - 90) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const half = Math.sqrt(w * w + h * h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half,
    );
    grad.addColorStop(0, bg.gradientFrom);
    grad.addColorStop(1, bg.gradientTo);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    return;
  }

  if (bg.type === 'radial-gradient') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) / 2);
    grad.addColorStop(0, bg.gradientFrom);
    grad.addColorStop(1, bg.gradientTo);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    return;
  }

  ctx.fillStyle = bg.color;
  ctx.fillRect(x, y, w, h);
}

export function roundedRectPath(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number,
): void {
  const maxR = Math.min(w, h) / 2;
  const rTL = Math.min(Math.max(0, tl), maxR);
  const rTR = Math.min(Math.max(0, tr), maxR);
  const rBR = Math.min(Math.max(0, br), maxR);
  const rBL = Math.min(Math.max(0, bl), maxR);

  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
  ctx.lineTo(x + w, y + h - rBR);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
  ctx.lineTo(x + rBL, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
  ctx.lineTo(x, y + rTL);
  ctx.quadraticCurveTo(x, y, x + rTL, y);
  ctx.closePath();
}

function parseObjectPosition(pos: string): { px: number; py: number } {
  const parts = pos.trim().split(/\s+/);
  const parsePart = (p?: string): number => {
    if (!p) return 0.5;
    if (p === 'left' || p === 'top') return 0;
    if (p === 'right' || p === 'bottom') return 1;
    if (p === 'center') return 0.5;
    if (p.endsWith('%')) {
      const n = Number(p.slice(0, -1));
      return Number.isFinite(n) ? Math.min(1, Math.max(0, n / 100)) : 0.5;
    }
    return 0.5;
  };
  return { px: parsePart(parts[0]), py: parsePart(parts[1] ?? parts[0]) };
}

function wrapCaptionLines(
  ctx: AnyCanvas2DContext,
  fullText: string,
  maxWidth: number,
  maxLines: 1 | 2,
): string[] {
  if (maxLines === 1 || ctx.measureText(fullText).width <= maxWidth) {
    if (ctx.measureText(fullText).width <= maxWidth) return [fullText];
    let cut = fullText;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
      cut = cut.slice(0, -1);
    }
    return [`${cut.trimEnd()}…`];
  }

  const words = fullText.split(/\s+/).filter(Boolean);
  let line1 = '';
  let idx = 0;
  while (idx < words.length) {
    const next = line1 ? `${line1} ${words[idx]}` : words[idx]!;
    if (line1 && ctx.measureText(next).width > maxWidth) break;
    line1 = next;
    idx++;
  }
  if (idx >= words.length) return [line1];

  let line2 = words.slice(idx).join(' ');
  if (ctx.measureText(line2).width > maxWidth) {
    while (line2.length > 1 && ctx.measureText(`${line2}…`).width > maxWidth) {
      line2 = line2.slice(0, -1);
    }
    line2 = `${line2.trimEnd()}…`;
  }
  return [line1, line2];
}

function drawCanvasCaption(
  ctx: AnyCanvas2DContext,
  cap: CaptionStyle,
  fontSizePx: number,
  paddingYPx: number,
  rawText: string,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  mode: 'inside' | 'outside',
): void {
  const display = cap.uppercase ? rawText.toUpperCase() : rawText;
  const weight = captionFontWeightToCss(cap.fontWeight);
  const family = captionFontFamilyToCss(cap.fontFamily);
  const italic = cap.italic ? 'italic ' : '';

  ctx.save();
  ctx.font = `${italic}${weight} ${fontSizePx}px ${family}`;

  const padX =
    cap.paddingX !== undefined
      ? Math.max(0, cap.paddingX)
      : mode === 'inside'
        ? Math.max(8, Math.round(fontSizePx * 0.6))
        : Math.max(6, Math.round(fontSizePx * 0.4));
  const maxTextW = Math.max(16, boxW - padX * 2);
  const lines = wrapCaptionLines(ctx, display, maxTextW, cap.maxLines);
  const lineH = Math.round(fontSizePx * 1.3);
  const textBlockH = lines.length * lineH;

  const innerFadePad =
    mode === 'inside' && cap.bgMode === 'gradient'
      ? Math.round(paddingYPx * 1.85 + fontSizePx * 0.55)
      : mode === 'inside'
        ? paddingYPx
        : Math.max(3, Math.round(paddingYPx * 0.55));
  const outerPad =
    mode === 'inside' ? paddingYPx : Math.max(3, Math.round(paddingYPx * 0.55));
  const outsideGap = mode === 'outside' ? Math.max(0, Math.round(cap.outsideGap ?? 2)) : 0;
  const outsideRadius = Math.max(0, cap.borderRadius ?? 6);

  const bandH =
    mode === 'inside'
      ? Math.min(boxH, textBlockH + outerPad + innerFadePad)
      : Math.min(Math.max(1, boxH - outsideGap), textBlockH + outerPad * 2);
  const bandY =
    mode === 'inside'
      ? cap.edge === 'top'
        ? boxY
        : boxY + boxH - bandH
      : cap.edge === 'top'
        ? boxY + boxH - bandH - outsideGap
        : boxY + outsideGap;

  if (cap.bgMode !== 'none' && cap.bgOpacity > 0) {
    if (cap.bgMode === 'solid') {
      ctx.fillStyle = hexToRgba(cap.bgColor, cap.bgOpacity);
    } else {
      const y0 = cap.edge === 'top' ? bandY : bandY + bandH;
      const y1 = cap.edge === 'top' ? bandY + bandH : bandY;
      const grad = ctx.createLinearGradient(boxX, y0, boxX, y1);
      grad.addColorStop(0, hexToRgba(cap.bgColor, cap.bgOpacity));
      grad.addColorStop(0.58, hexToRgba(cap.bgColor, cap.bgOpacity * 0.56));
      grad.addColorStop(1, hexToRgba(cap.bgColor, 0));
      ctx.fillStyle = grad;
    }
    if (mode === 'outside') {
      roundedRectPath(
        ctx,
        boxX,
        bandY,
        boxW,
        bandH,
        outsideRadius,
        outsideRadius,
        outsideRadius,
        outsideRadius,
      );
      ctx.fill();
    } else {
      ctx.fillRect(boxX, bandY, boxW, bandH);
    }
  }

  ctx.fillStyle = cap.color;
  ctx.textBaseline = 'top';
  ctx.textAlign = cap.align;
  if (cap.textShadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1.5;
  }

  const textX =
    cap.align === 'left'
      ? boxX + padX
      : cap.align === 'right'
        ? boxX + boxW - padX
        : boxX + boxW / 2;
  const textStartY =
    mode === 'inside' && cap.edge === 'bottom'
      ? bandY + bandH - outerPad - textBlockH
      : bandY + outerPad;

  for (let l = 0; l < lines.length; l++) {
    ctx.fillText(lines[l]!, textX, textStartY + l * lineH);
  }
  ctx.restore();
}

function drawCanvasYearBadge(
  ctx: AnyCanvas2DContext,
  resolved: ResolvedSlotStyle,
  releaseYear: number | null | undefined,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): void {
  const yb = resolved.yearBadge;
  if (!yb.enabled) return;
  const formatted = formatYearBadgeText(releaseYear, yb.format, yb.parentheses);
  if (!formatted) return;

  const align = getYearBadgeAlignment(yb.position);
  const weight = captionFontWeightToCss(yb.fontWeight);
  const family = captionFontFamilyToCss(yb.fontFamily);
  const italic = yb.italic ? 'italic ' : '';
  const fontSize = resolved.yearBadgeFontSizePx;
  const lineH = fontSize * 1.05;

  ctx.save();
  ctx.font = `${italic}${weight} ${fontSize}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxLineW = Math.max(...formatted.lines.map((line) => ctx.measureText(line).width), 1);
  const textBlockH = formatted.lines.length * lineH;
  const rotRad = (yb.rotation * Math.PI) / 180;
  const isQuarterTurn = yb.rotation === 90 || yb.rotation === 270;

  if (align.fullSlot) {
    if (yb.bgOpacity > 0) {
      ctx.fillStyle = hexToRgba(yb.bgColor, yb.bgOpacity);
      ctx.fillRect(sx, sy, sw, sh);
    }
    ctx.fillStyle = hexToRgba(yb.color, yb.textOpacity);
    ctx.translate(sx + sw / 2, sy + sh / 2);
    if (yb.rotation !== 0) {
      ctx.rotate(rotRad);
    }
    const startY = -((formatted.lines.length - 1) * lineH) / 2;
    formatted.lines.forEach((line, idx) => {
      ctx.fillText(line, 0, startY + idx * lineH);
    });
    ctx.restore();
    return;
  }

  const boxW = maxLineW + resolved.yearBadgePaddingXPx * 2;
  const boxH = textBlockH + resolved.yearBadgePaddingYPx * 2;
  const visualW = isQuarterTurn ? boxH : boxW;
  const visualH = isQuarterTurn ? boxW : boxH;

  const cx =
    align.horizontal === 'left'
      ? sx + resolved.yearBadgeOffsetXPx + visualW / 2
      : align.horizontal === 'right'
        ? sx + sw - resolved.yearBadgeOffsetXPx - visualW / 2
        : sx + sw / 2;
  const cy =
    align.vertical === 'top'
      ? sy + resolved.yearBadgeOffsetYPx + visualH / 2
      : align.vertical === 'bottom'
        ? sy + sh - resolved.yearBadgeOffsetYPx - visualH / 2
        : sy + sh / 2;

  ctx.translate(cx, cy);
  if (yb.rotation !== 0) {
    ctx.rotate(rotRad);
  }

  if (yb.bgOpacity > 0) {
    const r = resolved.yearBadgeRadiusPx;
    roundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, r, r, r, r);
    ctx.fillStyle = hexToRgba(yb.bgColor, yb.bgOpacity);
    ctx.fill();
  }

  ctx.fillStyle = hexToRgba(yb.color, yb.textOpacity);
  const startY = -((formatted.lines.length - 1) * lineH) / 2;
  formatted.lines.forEach((line, idx) => {
    ctx.fillText(line, 0, startY + idx * lineH);
  });
  ctx.restore();
}

function drawPlaceholderSlot(
  ctx: AnyCanvas2DContext,
  item: SlotItem,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): void {
  const iconSize = Math.max(22, Math.min(48, sw * 0.14));
  const fontSize = Math.max(12, Math.min(22, sw * 0.05));
  const label = item.rawQuery || (item.status === 'skipped' ? 'Saltato' : 'Vuota');
  const cx = sx + sw / 2;
  const cy = sy + sh / 2;

  ctx.save();

  // Measure label first so icon + label block is vertically centered
  let lines: string[] = [];
  if (label) {
    ctx.font = `500 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const maxW = Math.max(24, sw - 28);
    lines = wrapCaptionLines(ctx, label, maxW, 2);
  }
  const lineH = fontSize * 1.28;
  const gap = Math.max(8, Math.round(iconSize * 0.28));
  const textBlockH = lines.length * lineH;
  const totalH = iconSize + (lines.length > 0 ? gap + textBlockH : 0);
  const topY = cy - totalH / 2;

  // Single-path evenodd icon (zero overlapping strokes/opacity doubling, matches EmptyPosterIcon)
  const variant = getEmptyPosterVariant(item.slotId);
  const iw = iconSize;
  const ih = iconSize;
  const ix = cx - iw / 2;
  const iy = topY;

  ctx.fillStyle = 'rgba(242, 238, 230, 0.46)';
  if (typeof Path2D === 'function') {
    const d =
      variant === 'clapperboard'
        ? 'M4 10h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Zm1-6.5L18.4 1.3a1 1 0 0 1 1.15.82l.45 2.7L3.9 7.6l-.4-2.4a1.5 1.5 0 0 1 1.25-1.7l.25-.0ZM7.3 4.3l2.2 2.4 2.1-.35-2.2-2.4-2.1.35Zm5.5-.9 2.2 2.4 2.1-.35-2.2-2.4-2.1.35Z'
        : 'M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 3v2h2V6H5Zm12 0v2h2V6h-2Zm-8 0v12h6V6H9Zm-4 5v2h2v-2H5Zm12 0v2h2v-2h-2ZM5 16v2h2v-2H5Zm12 0v2h2v-2h-2Z';
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(iw / 24, ih / 24);
    const p = new Path2D(d);
    ctx.fill(p, 'evenodd');
    ctx.restore();
  } else {
    roundedRectPath(ctx, ix + iw * 0.12, iy + ih * 0.12, iw * 0.76, ih * 0.76, 3, 3, 3, 3);
    ctx.fill();
  }

  if (lines.length > 0) {
    ctx.fillStyle = 'rgba(242, 238, 230, 0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const textY = iy + ih + gap;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i]!, cx, textY + i * lineH);
    }
  }
  ctx.restore();
}

export function drawSingleSlot(
  ctx: AnyCanvas2DContext,
  project: Project,
  metrics: GridMetrics,
  item: SlotItem,
  geom: SlotGeometry,
  image: DrawableSource | null,
  interactive = false,
): void {
  const sx = geom.slotX;
  const sy = geom.slotY;
  const sw = geom.slotW;
  const sh = geom.slotH;
  const resolved = resolveSlotStyle(project.globalStyle, item.styleOverride, metrics.slotHeight);

  const rawCaptionBase =
    resolved.captionText?.trim() ||
    item.tmdb?.title ||
    item.rawQuery ||
    item.image?.localFileName ||
    '';
  const { title: captionTitle, yearSuffix } = formatCaptionLabel(
    rawCaptionBase,
    item.tmdb?.releaseYear,
    resolved.caption.showYear,
  );
  const fullCaptionText = `${captionTitle}${yearSuffix}`;

  ctx.save();
  ctx.globalAlpha = resolved.opacity;

  // Ombra esterna dello slot (prima del clip)
  ctx.save();
  if (applySlotShadow(ctx, resolved.shadow)) {
    roundedRectPath(
      ctx,
      sx,
      sy,
      sw,
      sh,
      resolved.borderRadiusPx.topLeft,
      resolved.borderRadiusPx.topRight,
      resolved.borderRadiusPx.bottomRight,
      resolved.borderRadiusPx.bottomLeft,
    );
    ctx.fillStyle =
      resolved.slotBackground.type === 'transparent'
        ? 'rgba(0, 0, 0, 1)'
        : resolved.slotBackground.color || '#101012';
    ctx.fill();
  }
  ctx.restore();

  roundedRectPath(
    ctx,
    sx,
    sy,
    sw,
    sh,
    resolved.borderRadiusPx.topLeft,
    resolved.borderRadiusPx.topRight,
    resolved.borderRadiusPx.bottomRight,
    resolved.borderRadiusPx.bottomLeft,
  );
  ctx.save();
  ctx.clip();
  fillBackground(ctx, resolved.slotBackground, sx, sy, sw, sh);

  const innerX = sx + resolved.slotPaddingPx.left;
  const innerY = sy + resolved.slotPaddingPx.top;
  const innerW = Math.max(1, sw - resolved.slotPaddingPx.left - resolved.slotPaddingPx.right);
  const innerH = Math.max(1, sh - resolved.slotPaddingPx.top - resolved.slotPaddingPx.bottom);

  if (image) {
    const dims = getSourceDimensions(image);
    if (dims.width > 0 && dims.height > 0) {
      const { px, py } = parseObjectPosition(resolved.objectPosition);
      const zoom = resolved.zoom || 1;

      ctx.save();
      if (resolved.rotation !== 0) {
        const icx = innerX + innerW / 2;
        const icy = innerY + innerH / 2;
        ctx.translate(icx, icy);
        ctx.rotate((resolved.rotation * Math.PI) / 180);
        ctx.translate(-icx, -icy);
      }

      if (resolved.objectFit === 'fill') {
        ctx.drawImage(image, innerX, innerY, innerW, innerH);
      } else if (resolved.objectFit === 'contain') {
        const ratio = Math.min(innerW / dims.width, innerH / dims.height) * zoom;
        const dw = dims.width * ratio;
        const dh = dims.height * ratio;
        const dx = innerX + (innerW - dw) * px;
        const dy = innerY + (innerH - dh) * py;
        ctx.drawImage(image, dx, dy, dw, dh);
      } else {
        const ratio = Math.max(innerW / dims.width, innerH / dims.height) * zoom;
        const dw = dims.width * ratio;
        const dh = dims.height * ratio;
        const dx = innerX + (innerW - dw) * px;
        const dy = innerY + (innerH - dh) * py;
        ctx.drawImage(image, dx, dy, dw, dh);
      }
      ctx.restore();
    }
  } else if (interactive) {
    drawPlaceholderSlot(ctx, item, innerX, innerY, innerW, innerH);
  }

  if (resolved.shadow === 'inset') {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 10;
    roundedRectPath(
      ctx,
      sx - 5,
      sy - 5,
      sw + 10,
      sh + 10,
      resolved.borderRadiusPx.topLeft,
      resolved.borderRadiusPx.topRight,
      resolved.borderRadiusPx.bottomRight,
      resolved.borderRadiusPx.bottomLeft,
    );
    ctx.stroke();
    ctx.restore();
  }

  if (resolved.caption.enabled && resolved.caption.placement === 'inside' && captionTitle) {
    drawCanvasCaption(
      ctx,
      resolved.caption,
      resolved.captionFontSizePx,
      resolved.captionPaddingYPx,
      fullCaptionText,
      sx,
      sy,
      sw,
      sh,
      'inside',
    );
  }

  drawCanvasYearBadge(ctx, resolved, item.tmdb?.releaseYear, sx, sy, sw, sh);

  ctx.restore();

  if (resolved.border.style !== 'none' && resolved.border.width > 0) {
    ctx.strokeStyle = borderColorToCss(resolved.border.color, resolved.border.opacity ?? 1);
    if (resolved.border.style === 'dashed') ctx.setLineDash([12, 8]);
    else if (resolved.border.style === 'dotted') ctx.setLineDash([3, 6]);
    else ctx.setLineDash([]);

    if (resolved.border.style === 'double' && resolved.border.width >= 3) {
      const lineW = Math.max(1, resolved.border.width / 3);
      ctx.lineWidth = lineW;
      roundedRectPath(
        ctx,
        sx + lineW / 2,
        sy + lineW / 2,
        sw - lineW,
        sh - lineW,
        resolved.borderRadiusPx.topLeft,
        resolved.borderRadiusPx.topRight,
        resolved.borderRadiusPx.bottomRight,
        resolved.borderRadiusPx.bottomLeft,
      );
      ctx.stroke();
      const inset = resolved.border.width - lineW / 2;
      roundedRectPath(
        ctx,
        sx + inset,
        sy + inset,
        sw - inset * 2,
        sh - inset * 2,
        Math.max(0, resolved.borderRadiusPx.topLeft - inset),
        Math.max(0, resolved.borderRadiusPx.topRight - inset),
        Math.max(0, resolved.borderRadiusPx.bottomRight - inset),
        Math.max(0, resolved.borderRadiusPx.bottomLeft - inset),
      );
      ctx.stroke();
    } else {
      roundedRectPath(
        ctx,
        sx + resolved.border.width / 2,
        sy + resolved.border.width / 2,
        sw - resolved.border.width,
        sh - resolved.border.width,
        resolved.borderRadiusPx.topLeft,
        resolved.borderRadiusPx.topRight,
        resolved.borderRadiusPx.bottomRight,
        resolved.borderRadiusPx.bottomLeft,
      );
      ctx.lineWidth = resolved.border.width;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  if (resolved.caption.enabled && resolved.caption.placement === 'outside' && captionTitle) {
    if (resolved.caption.edge === 'top' && metrics.extraTop > 0) {
      drawCanvasCaption(
        ctx,
        resolved.caption,
        resolved.captionFontSizePx,
        resolved.captionPaddingYPx,
        fullCaptionText,
        sx,
        geom.cellY,
        sw,
        metrics.extraTop,
        'outside',
      );
    } else if (resolved.caption.edge === 'bottom' && metrics.extraBottom > 0) {
      drawCanvasCaption(
        ctx,
        resolved.caption,
        resolved.captionFontSizePx,
        resolved.captionPaddingYPx,
        fullCaptionText,
        sx,
        sy + sh,
        sw,
        metrics.extraBottom,
        'outside',
      );
    }
  }

  ctx.restore();
}

export function drawEmptyGridCells(
  ctx: AnyCanvas2DContext,
  project: Project,
  metrics: GridMetrics,
  visibleCount: number,
  visibleBounds?: CanvasBounds,
): void {
  const emptyCount = Math.max(0, metrics.totalSlots - visibleCount);
  if (emptyCount === 0) return;
  const padL = metrics.outerPaddingPx.left + metrics.gridOffsetX;
  const padT = metrics.outerPaddingPx.top + metrics.gridOffsetY;
  const r = resolveRadiusPx(
    project.globalStyle.border.radius,
    project.globalStyle.border.radiusUnit,
    metrics.slotHeight,
  );

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  const shiftUnit = metrics.slotWidth + metrics.gapXPx;
  const align = project.grid.lastRowAlign ?? 'start';
  const { lastRowStartIndex, offsetPx: lastRowOffsetPx } = computeLastRowOffsetPx(
    visibleCount,
    metrics.cols,
    metrics.slotWidth,
    metrics.gapXPx,
    align,
  );
  const drawGuide = (sx: number, sy: number) => {
    const aabb: CanvasBounds = {
      minX: sx,
      minY: sy,
      maxX: sx + metrics.slotWidth,
      maxY: sy + metrics.slotHeight,
    };
    if (visibleBounds && !intersectsBounds(aabb, visibleBounds)) return;
    roundedRectPath(
      ctx,
      sx,
      sy,
      metrics.slotWidth,
      metrics.slotHeight,
      r.topLeft,
      r.topRight,
      r.bottomRight,
      r.bottomLeft,
    );
    ctx.fill();
    ctx.stroke();
  };

  if (align !== 'start' && lastRowOffsetPx > 0 && lastRowStartIndex < visibleCount) {
    const lastRow = Math.floor(lastRowStartIndex / metrics.cols);
    const remainder = visibleCount - lastRowStartIndex;
    const missing = metrics.cols - remainder;
    const sy = padT + lastRow * (metrics.rowHeight + metrics.gapYPx) + metrics.extraTop;
    const firstItemX = padL + lastRowOffsetPx;
    const lastItemX = padL + (remainder - 1) * shiftUnit + lastRowOffsetPx;

    if (align === 'end') {
      for (let k = 0; k < missing; k++) {
        drawGuide(padL + k * shiftUnit, sy);
      }
    } else {
      const leftCount = Math.floor(missing / 2);
      const rightCount = missing - leftCount;
      for (let k = 1; k <= leftCount; k++) {
        drawGuide(firstItemX - k * shiftUnit, sy);
      }
      for (let k = 1; k <= rightCount; k++) {
        drawGuide(lastItemX + k * shiftUnit, sy);
      }
    }

    const nextRowStart = (lastRow + 1) * metrics.cols;
    for (let i = nextRowStart; i < metrics.totalSlots; i++) {
      const col = i % metrics.cols;
      const row = Math.floor(i / metrics.cols);
      const sx = padL + col * shiftUnit;
      const rowY = padT + row * (metrics.rowHeight + metrics.gapYPx) + metrics.extraTop;
      drawGuide(sx, rowY);
    }
  } else {
    for (let i = visibleCount; i < metrics.totalSlots; i++) {
      const col = i % metrics.cols;
      const row = Math.floor(i / metrics.cols);
      const sx = padL + col * shiftUnit;
      const sy = padT + row * (metrics.rowHeight + metrics.gapYPx) + metrics.extraTop;
      drawGuide(sx, sy);
    }
  }

  ctx.setLineDash([]);
  ctx.restore();
}

export function drawSlotHighlight(
  ctx: AnyCanvas2DContext,
  project: Project,
  metrics: GridMetrics,
  item: SlotItem,
  geom: SlotGeometry,
  scale: number,
  kind: 'selected' | 'hover',
): void {
  const inv = Math.min(24, Math.max(0.35, 1 / Math.max(0.02, scale)));
  const resolved = resolveSlotStyle(project.globalStyle, item.styleOverride, metrics.slotHeight);
  const r = resolved.borderRadiusPx;

  ctx.save();
  if (geom.rotationDeg !== 0) {
    ctx.translate(geom.cx, geom.cy);
    ctx.rotate((geom.rotationDeg * Math.PI) / 180);
    ctx.translate(-geom.cx, -geom.cy);
  }

  if (kind === 'hover') {
    const off = 2 * inv;
    roundedRectPath(
      ctx,
      geom.slotX - off,
      geom.slotY - off,
      geom.slotW + off * 2,
      geom.slotH + off * 2,
      r.topLeft + off,
      r.topRight + off,
      r.bottomRight + off,
      r.bottomLeft + off,
    );
    ctx.strokeStyle = 'rgba(220, 104, 75, 0.78)';
    ctx.lineWidth = 2 * inv;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Selected ring: inner white hairline + outer dark halo + accent ring
  roundedRectPath(
    ctx,
    geom.slotX + inv,
    geom.slotY + inv,
    Math.max(1, geom.slotW - inv * 2),
    Math.max(1, geom.slotH - inv * 2),
    Math.max(0, r.topLeft - inv),
    Math.max(0, r.topRight - inv),
    Math.max(0, r.bottomRight - inv),
    Math.max(0, r.bottomLeft - inv),
  );
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.6 * inv;
  ctx.stroke();

  const outerOff = 3 * inv;
  roundedRectPath(
    ctx,
    geom.slotX - outerOff,
    geom.slotY - outerOff,
    geom.slotW + outerOff * 2,
    geom.slotH + outerOff * 2,
    r.topLeft + outerOff,
    r.topRight + outerOff,
    r.bottomRight + outerOff,
    r.bottomLeft + outerOff,
  );
  ctx.strokeStyle = 'rgba(10, 10, 12, 0.92)';
  ctx.lineWidth = 6 * inv;
  ctx.stroke();

  ctx.strokeStyle = '#dc684b';
  ctx.lineWidth = 3 * inv;
  ctx.stroke();
  ctx.restore();
}

export function renderCollageScene(
  ctx: AnyCanvas2DContext,
  project: Project,
  metrics: GridMetrics,
  options: CanvasSceneDrawOptions,
): void {
  const {
    getSlotImage,
    visibleBounds,
    ambientImage = null,
    interactive = false,
    showCheckerboard = false,
    selectedSlotId = null,
    hoveredSlotId = null,
    focusMode = 'off',
    skipSelectedOverlay = false,
    overlayScale = 1,
    excludedSlotIds,
  } = options;

  const geometries =
    options.geometries ?? computeSlotGeometries(project, metrics, excludedSlotIds);
  const bg = project.globalStyle.background;

  if (showCheckerboard && bg.type === 'transparent') {
    drawCheckerboard(ctx, 0, 0, metrics.canvasWidth, metrics.canvasHeight, 24);
  } else if (bg.type === 'ambient-blur') {
    drawAmbientImage(
      ctx,
      ambientImage,
      bg.color || '#101012',
      0,
      0,
      metrics.canvasWidth,
      metrics.canvasHeight,
    );
  } else {
    fillBackground(ctx, bg, 0, 0, metrics.canvasWidth, metrics.canvasHeight);
  }

  let selectedGeom: SlotGeometry | null = null;
  let hoveredGeom: SlotGeometry | null = null;

  for (const geom of geometries) {
    const item = project.items[geom.itemIndex];
    if (!item) continue;
    if (interactive && selectedSlotId === geom.slotId) {
      selectedGeom = geom;
      continue;
    }
    if (interactive && hoveredSlotId === geom.slotId) {
      hoveredGeom = geom;
    }
    if (visibleBounds && !intersectsBounds(geom.aabb, visibleBounds)) continue;
    const img = getSlotImage(item.slotId, item);
    drawSingleSlot(ctx, project, metrics, item, geom, img, interactive);
  }

  if (interactive) {
    drawEmptyGridCells(
      ctx,
      project,
      metrics,
      Math.min(project.items.length, metrics.totalSlots),
      visibleBounds,
    );
  }

  if (interactive && selectedGeom && !skipSelectedOverlay) {
    const selectedItem = project.items[selectedGeom.itemIndex];
    if (selectedItem) {
      if (focusMode !== 'off') {
        ctx.save();
        ctx.fillStyle = focusMode === 'blur' ? 'rgba(8, 8, 10, 0.66)' : 'rgba(8, 8, 10, 0.6)';
        ctx.fillRect(0, 0, metrics.canvasWidth, metrics.canvasHeight);
        ctx.restore();
      }
      if (!visibleBounds || intersectsBounds(selectedGeom.aabb, visibleBounds)) {
        const img = getSlotImage(selectedItem.slotId, selectedItem);
        drawSingleSlot(ctx, project, metrics, selectedItem, selectedGeom, img, interactive);
        drawSlotHighlight(ctx, project, metrics, selectedItem, selectedGeom, overlayScale, 'selected');
      }
    }
  }

  if (interactive && hoveredGeom && hoveredGeom.slotId !== selectedSlotId && !skipSelectedOverlay) {
    const hoveredItem = project.items[hoveredGeom.itemIndex];
    if (hoveredItem && (!visibleBounds || intersectsBounds(hoveredGeom.aabb, visibleBounds))) {
      drawSlotHighlight(ctx, project, metrics, hoveredItem, hoveredGeom, overlayScale, 'hover');
    }
  }
}
