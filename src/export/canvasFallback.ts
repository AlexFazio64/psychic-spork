import type { GridMetrics } from '../domain/layout.ts';
import { resolveSlotStyle } from '../domain/styles.ts';
import type { BackgroundStyle, Project } from '../domain/types.ts';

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
  const padL = project.globalStyle.outerPadding.left;
  const padT = project.globalStyle.outerPadding.top;

  for (let i = 0; i < visibleItems.length; i++) {
    const item = visibleItems[i];
    if (!item || excludedSlotIds.has(item.slotId)) continue;

    const col = i % metrics.cols;
    const row = Math.floor(i / metrics.cols);
    const sx = padL + col * (metrics.slotWidth + project.globalStyle.gapX);
    const sy = padT + row * (metrics.slotHeight + project.globalStyle.gapY);
    const sw = metrics.slotWidth;
    const sh = metrics.slotHeight;

    const resolved = resolveSlotStyle(project.globalStyle, item.styleOverride);

    ctx.save();
    ctx.globalAlpha = resolved.opacity;

    if (resolved.rotation !== 0) {
      ctx.translate(sx + sw / 2, sy + sh / 2);
      ctx.rotate((resolved.rotation * Math.PI) / 180);
      ctx.translate(-(sx + sw / 2), -(sy + sh / 2));
    }

    roundedRectPath(
      ctx,
      sx,
      sy,
      sw,
      sh,
      resolved.border.radius.topLeft,
      resolved.border.radius.topRight,
      resolved.border.radius.bottomRight,
      resolved.border.radius.bottomLeft,
    );
    ctx.save();
    ctx.clip();
    fillBackground(ctx, resolved.slotBackground, sx, sy, sw, sh);

    const innerX = sx + resolved.slotPadding.left;
    const innerY = sy + resolved.slotPadding.top;
    const innerW = Math.max(1, sw - resolved.slotPadding.left - resolved.slotPadding.right);
    const innerH = Math.max(1, sh - resolved.slotPadding.top - resolved.slotPadding.bottom);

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

    if (resolved.caption.enabled) {
      const label =
        resolved.captionText?.trim() ||
        item.tmdb?.title ||
        item.rawQuery ||
        item.image?.localFileName ||
        '';
      if (label) {
        const yearSuffix =
          resolved.caption.showYear && item.tmdb?.releaseYear
            ? ` (${item.tmdb.releaseYear})`
            : '';
        const text = `${label}${yearSuffix}`;
        const barH = Math.round(resolved.caption.fontSize * 2.1);
        const barY = resolved.caption.position === 'top' ? sy : sy + sh - barH;
        ctx.fillStyle = resolved.caption.background;
        ctx.fillRect(sx, barY, sw, barH);
        ctx.fillStyle = resolved.caption.color;
        ctx.font = `600 ${resolved.caption.fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, sx + sw / 2, barY + barH / 2, sw - 16);
      }
    }

    ctx.restore();

    if (resolved.border.style !== 'none' && resolved.border.width > 0) {
      roundedRectPath(
        ctx,
        sx + resolved.border.width / 2,
        sy + resolved.border.width / 2,
        sw - resolved.border.width,
        sh - resolved.border.width,
        resolved.border.radius.topLeft,
        resolved.border.radius.topRight,
        resolved.border.radius.bottomRight,
        resolved.border.radius.bottomLeft,
      );
      ctx.strokeStyle = resolved.border.color;
      ctx.lineWidth = resolved.border.width;
      if (resolved.border.style === 'dashed') ctx.setLineDash([12, 8]);
      else if (resolved.border.style === 'dotted') ctx.setLineDash([3, 6]);
      else ctx.setLineDash([]);
      ctx.stroke();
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
