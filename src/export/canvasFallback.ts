import { computeLastRowOffsetPx, type GridMetrics } from '../domain/layout.ts';
import {
  captionFontFamilyToCss,
  captionFontWeightToCss,
  formatCaptionLabel,
  formatYearBadgeText,
  getYearBadgeAlignment,
  hexToRgba,
  resolveSlotStyle,
  type ResolvedSlotStyle,
} from '../domain/styles.ts';
import type { BackgroundStyle, CaptionStyle, Project } from '../domain/types.ts';

function fillBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundStyle,
  x: number,
  y: number,
  w: number,
  h: number,
) {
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

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number,
) {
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Errore caricamento immagine su Canvas.'));
    img.src = src;
  });
}

function wrapCaptionLines(
  ctx: CanvasRenderingContext2D,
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
  ctx: CanvasRenderingContext2D,
  cap: CaptionStyle,
  fontSizePx: number,
  paddingYPx: number,
  rawText: string,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  mode: 'inside' | 'outside',
) {
  const display = cap.uppercase ? rawText.toUpperCase() : rawText;
  const weight = captionFontWeightToCss(cap.fontWeight);
  const family = captionFontFamilyToCss(cap.fontFamily);
  const italic = cap.italic ? 'italic ' : '';

  ctx.save();
  ctx.font = `${italic}${weight} ${fontSizePx}px ${family}`;

  const padX =
    mode === 'inside'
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

  const bandH =
    mode === 'inside'
      ? Math.min(boxH, textBlockH + outerPad + innerFadePad)
      : Math.min(boxH, textBlockH + outerPad * 2);
  const bandY =
    mode === 'inside'
      ? cap.edge === 'top'
        ? boxY
        : boxY + boxH - bandH
      : cap.edge === 'top'
        ? boxY + boxH - bandH - 2
        : boxY + 2;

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
      roundedRectPath(ctx, boxX, bandY, boxW, bandH, 6, 6, 6, 6);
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
  ctx: CanvasRenderingContext2D,
  resolved: ResolvedSlotStyle,
  releaseYear: number | null | undefined,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
) {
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

  const maxLineW = Math.max(
    ...formatted.lines.map((line) => ctx.measureText(line).width),
    1,
  );
  const textBlockH = formatted.lines.length * lineH;

  if (align.fullSlot) {
    if (yb.bgOpacity > 0) {
      ctx.fillStyle = hexToRgba(yb.bgColor, yb.bgOpacity);
      ctx.fillRect(sx, sy, sw, sh);
    }
    ctx.fillStyle = hexToRgba(yb.color, yb.textOpacity);
    ctx.translate(sx + sw / 2, sy + sh / 2);
    if (yb.rotation === 90) {
      ctx.rotate(-Math.PI / 2);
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
  const visualW = yb.rotation === 90 ? boxH : boxW;
  const visualH = yb.rotation === 90 ? boxW : boxH;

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
  if (yb.rotation === 90) {
    ctx.rotate(-Math.PI / 2);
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

/**
 * Fallback Canvas 2D ad alte prestazioni per l'export PNG lossless.
 */
export async function renderCollageCanvas2D(
  project: Project,
  metrics: GridMetrics,
  hydratedUrls: Record<string, string>,
  scale: number,
  excludedSlotIds: Set<string> = new Set(),
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(metrics.canvasWidth * scale);
  canvas.height = Math.round(metrics.canvasHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contesto Canvas 2D non disponibile.');
  }

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  fillBackground(ctx, project.globalStyle.background, 0, 0, metrics.canvasWidth, metrics.canvasHeight);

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

  for (let i = 0; i < visibleItems.length; i++) {
    const item = visibleItems[i];
    if (!item || excludedSlotIds.has(item.slotId)) continue;

    const col = i % metrics.cols;
    const row = Math.floor(i / metrics.cols);
    const rowShift = i >= lastRowStartIndex ? lastRowOffsetPx : 0;
    const sx = padL + col * (metrics.slotWidth + metrics.gapXPx) + rowShift;
    const cellY = padT + row * (metrics.rowHeight + metrics.gapYPx);
    const sy = cellY + metrics.extraTop;
    const sw = metrics.slotWidth;
    const sh = metrics.slotHeight;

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

    if (resolved.rotation !== 0) {
      const cx = sx + sw / 2;
      const cy = cellY + metrics.rowHeight / 2;
      ctx.translate(cx, cy);
      ctx.rotate((resolved.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }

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

    const dataUrl = hydratedUrls[item.slotId];
    if (dataUrl) {
      try {
        const img = await loadImage(dataUrl);
        const { px, py } = parseObjectPosition(resolved.objectPosition);
        const zoom = resolved.zoom || 1;

        if (resolved.objectFit === 'fill') {
          ctx.drawImage(img, innerX, innerY, innerW, innerH);
        } else if (resolved.objectFit === 'contain') {
          const ratio = Math.min(innerW / img.naturalWidth, innerH / img.naturalHeight) * zoom;
          const dw = img.naturalWidth * ratio;
          const dh = img.naturalHeight * ratio;
          const dx = innerX + (innerW - dw) * px;
          const dy = innerY + (innerH - dh) * py;
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          // cover
          const ratio = Math.max(innerW / img.naturalWidth, innerH / img.naturalHeight) * zoom;
          const dw = img.naturalWidth * ratio;
          const dh = img.naturalHeight * ratio;
          const dx = innerX + (innerW - dw) * px;
          const dy = innerY + (innerH - dh) * py;
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      } catch {
        // Skip broken image draw
      }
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
      ctx.strokeStyle = resolved.border.color;
      ctx.lineWidth = resolved.border.width;
      if (resolved.border.style === 'dashed') ctx.setLineDash([12, 8]);
      else if (resolved.border.style === 'dotted') ctx.setLineDash([3, 6]);
      else ctx.setLineDash([]);
      ctx.stroke();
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
          cellY,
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

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Impossibile generare il PNG dal Canvas 2D.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
