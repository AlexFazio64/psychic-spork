import { getFontCssStack } from './fonts.ts';
import type {
  BackgroundStyle,
  BorderRadius,
  BorderStyle,
  BoxSpacing,
  CaptionFontWeight,
  CaptionStyle,
  GlobalStyle,
  ObjectFitMode,
  ShadowPreset,
  SizeUnit,
  SlotStyleOverride,
  YearBadgeFormat,
  YearBadgePosition,
  YearBadgeStyle,
} from './types.ts';

export interface ResolvedSlotStyle {
  slotBackground: BackgroundStyle;
  slotPadding: BoxSpacing;
  slotPaddingUnit: SizeUnit;
  slotPaddingPx: BoxSpacing;
  border: BorderStyle;
  borderRadiusPx: BorderRadius;
  shadow: ShadowPreset;
  opacity: number;
  objectFit: ObjectFitMode;
  objectPosition: string;
  zoom: number;
  rotation: number;
  caption: CaptionStyle;
  captionFontSizePx: number;
  captionPaddingYPx: number;
  yearBadge: YearBadgeStyle;
  yearBadgeFontSizePx: number;
  yearBadgePaddingXPx: number;
  yearBadgePaddingYPx: number;
  yearBadgeOffsetXPx: number;
  yearBadgeOffsetYPx: number;
  yearBadgeRadiusPx: number;
  captionText?: string;
}

export function resolveLengthPx(value: number, unit: SizeUnit, slotHeightPx: number): number {
  if (unit === 'pct') {
    return Math.round(((value * Math.max(0, slotHeightPx)) / 100) * 100) / 100;
  }
  return value;
}

export function resolveSpacingPx(
  spacing: BoxSpacing,
  unit: SizeUnit,
  slotHeightPx: number,
): BoxSpacing {
  return {
    top: resolveLengthPx(spacing.top, unit, slotHeightPx),
    right: resolveLengthPx(spacing.right, unit, slotHeightPx),
    bottom: resolveLengthPx(spacing.bottom, unit, slotHeightPx),
    left: resolveLengthPx(spacing.left, unit, slotHeightPx),
  };
}

export function resolveRadiusPx(
  radius: BorderRadius,
  unit: SizeUnit,
  slotHeightPx: number,
): BorderRadius {
  return {
    topLeft: resolveLengthPx(radius.topLeft, unit, slotHeightPx),
    topRight: resolveLengthPx(radius.topRight, unit, slotHeightPx),
    bottomRight: resolveLengthPx(radius.bottomRight, unit, slotHeightPx),
    bottomLeft: resolveLengthPx(radius.bottomLeft, unit, slotHeightPx),
  };
}

export function convertUnitValue(
  value: number,
  fromUnit: SizeUnit,
  toUnit: SizeUnit,
  slotHeightPx: number,
  decimals = 1,
): number {
  if (fromUnit === toUnit) return value;
  const safeRef = Math.max(1, slotHeightPx);
  if (fromUnit === 'px' && toUnit === 'pct') {
    return Number(((value / safeRef) * 100).toFixed(decimals));
  }
  return Math.round((value * safeRef) / 100);
}

export function resolveSlotStyle(
  globalStyle: GlobalStyle,
  override: SlotStyleOverride,
  slotHeightPx = 600,
): ResolvedSlotStyle {
  const slotPadding: BoxSpacing = {
    ...globalStyle.slotPadding,
    ...override.slotPadding,
  };
  const slotPaddingUnit: SizeUnit = override.slotPaddingUnit ?? globalStyle.slotPaddingUnit;
  const border: BorderStyle = {
    width: override.border?.width ?? globalStyle.border.width,
    style: override.border?.style ?? globalStyle.border.style,
    color: override.border?.color ?? globalStyle.border.color,
    opacity: override.border?.opacity ?? globalStyle.border.opacity ?? 1,
    radius: {
      ...globalStyle.border.radius,
      ...override.border?.radius,
    },
    radiusUnit: override.border?.radiusUnit ?? globalStyle.border.radiusUnit,
  };
  const caption: CaptionStyle = {
    ...globalStyle.caption,
    ...override.caption,
  };
  const yearBadge: YearBadgeStyle = {
    ...globalStyle.yearBadge,
    ...override.yearBadge,
  };

  return {
    slotBackground: {
      ...globalStyle.slotBackground,
      ...override.slotBackground,
    },
    slotPadding,
    slotPaddingUnit,
    slotPaddingPx: resolveSpacingPx(slotPadding, slotPaddingUnit, slotHeightPx),
    border,
    borderRadiusPx: resolveRadiusPx(border.radius, border.radiusUnit, slotHeightPx),
    shadow: override.shadow ?? globalStyle.shadow,
    opacity: override.opacity ?? globalStyle.opacity,
    objectFit: override.objectFit ?? globalStyle.objectFit,
    objectPosition: override.objectPosition ?? globalStyle.objectPosition,
    zoom: override.zoom ?? 1,
    rotation: override.rotation ?? 0,
    caption,
    captionFontSizePx: resolveLengthPx(caption.fontSize, caption.fontSizeUnit, slotHeightPx),
    captionPaddingYPx: resolveLengthPx(caption.paddingY, caption.paddingYUnit, slotHeightPx),
    yearBadge,
    yearBadgeFontSizePx: resolveLengthPx(yearBadge.fontSize, yearBadge.fontSizeUnit, slotHeightPx),
    yearBadgePaddingXPx: resolveLengthPx(yearBadge.paddingX, yearBadge.paddingUnit, slotHeightPx),
    yearBadgePaddingYPx: resolveLengthPx(yearBadge.paddingY, yearBadge.paddingUnit, slotHeightPx),
    yearBadgeOffsetXPx: resolveLengthPx(yearBadge.offsetX, yearBadge.offsetUnit, slotHeightPx),
    yearBadgeOffsetYPx: resolveLengthPx(yearBadge.offsetY, yearBadge.offsetUnit, slotHeightPx),
    yearBadgeRadiusPx: resolveLengthPx(yearBadge.borderRadius, yearBadge.borderRadiusUnit, slotHeightPx),
    captionText: override.captionText,
  };
}

export function backgroundToCss(bg: BackgroundStyle): string {
  switch (bg.type) {
    case 'transparent':
      return 'transparent';
    case 'linear-gradient':
      return `linear-gradient(${bg.gradientAngle}deg, ${bg.gradientFrom}, ${bg.gradientTo})`;
    case 'radial-gradient':
      return `radial-gradient(circle, ${bg.gradientFrom}, ${bg.gradientTo})`;
    case 'ambient-blur':
    case 'solid':
    default:
      return bg.color;
  }
}

export function borderColorToCss(color: string, opacity = 1): string {
  const safeOpacity = Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : 1;
  if (safeOpacity >= 0.999) return color;
  return hexToRgba(color, safeOpacity);
}

export function spacingToCss(spacing: BoxSpacing): string {
  return `${spacing.top}px ${spacing.right}px ${spacing.bottom}px ${spacing.left}px`;
}

export function radiusToCss(radius: BorderRadius): string {
  return `${radius.topLeft}px ${radius.topRight}px ${radius.bottomRight}px ${radius.bottomLeft}px`;
}

export function shadowToCss(preset: ShadowPreset): string {
  switch (preset) {
    case 'soft':
      return '0 4px 12px rgba(0, 0, 0, 0.28), 0 12px 28px rgba(0, 0, 0, 0.22)';
    case 'medium':
      return '0 8px 20px rgba(0, 0, 0, 0.4), 0 20px 44px rgba(0, 0, 0, 0.34)';
    case 'dramatic':
      return '0 14px 30px rgba(0, 0, 0, 0.58), 0 28px 68px rgba(0, 0, 0, 0.52), 0 0 0 1px rgba(255, 255, 255, 0.08)';
    case 'float':
      return '0 18px 38px rgba(0, 0, 0, 0.42), 0 36px 80px rgba(0, 0, 0, 0.28)';
    case 'sharp':
      return '6px 6px 0 rgba(0, 0, 0, 0.65)';
    case 'glow':
      return '0 0 18px rgba(255, 255, 255, 0.16), 0 10px 26px rgba(0, 0, 0, 0.42)';
    case 'inset':
      return 'inset 0 0 24px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.08)';
    case 'none':
    default:
      return 'none';
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, Math.round(alpha * 1000) / 1000));
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
  }
  return `rgba(10, 10, 13, ${safeAlpha})`;
}

export function captionFontFamilyToCss(family: string): string {
  return getFontCssStack(family);
}

export function captionFontWeightToCss(weight: CaptionFontWeight): number {
  switch (weight) {
    case 'normal':
      return 400;
    case 'bold':
      return 700;
    case 'semibold':
    default:
      return 600;
  }
}

export function captionBackgroundToCss(
  caption: Pick<CaptionStyle, 'bgMode' | 'bgColor' | 'bgOpacity' | 'edge'>,
): string {
  if (caption.bgMode === 'none' || caption.bgOpacity <= 0) {
    return 'transparent';
  }
  if (caption.bgMode === 'solid') {
    return hexToRgba(caption.bgColor, caption.bgOpacity);
  }
  const dir = caption.edge === 'top' ? 'to bottom' : 'to top';
  const strong = hexToRgba(caption.bgColor, caption.bgOpacity);
  const mid = hexToRgba(caption.bgColor, caption.bgOpacity * 0.56);
  const clear = hexToRgba(caption.bgColor, 0);
  return `linear-gradient(${dir}, ${strong} 0%, ${mid} 58%, ${clear} 100%)`;
}

export function captionTextShadowToCss(enabled: boolean): string {
  return enabled ? '0 1px 3px rgba(0, 0, 0, 0.85), 0 3px 10px rgba(0, 0, 0, 0.55)' : 'none';
}

export function computeOutsideCaptionHeight(metrics: {
  fontSizePx: number;
  maxLines: 1 | 2;
  paddingYPx: number;
  outsideGapPx?: number;
}): number {
  const lineBlock = Math.ceil(metrics.fontSizePx * 1.3 * metrics.maxLines);
  const outerPad = Math.max(3, Math.round(metrics.paddingYPx * 0.55));
  const gap = Math.max(0, Math.round(metrics.outsideGapPx ?? 2));
  return Math.max(16, Math.round(lineBlock + outerPad * 2 + gap));
}

export function computeOutsideCaptionHeightPx(
  caption: Pick<CaptionStyle, 'fontSize' | 'fontSizeUnit' | 'maxLines' | 'paddingY' | 'paddingYUnit' | 'outsideGap'>,
  slotHeightPx: number,
): number {
  return computeOutsideCaptionHeight({
    fontSizePx: resolveLengthPx(caption.fontSize, caption.fontSizeUnit, slotHeightPx),
    paddingYPx: resolveLengthPx(caption.paddingY, caption.paddingYUnit, slotHeightPx),
    maxLines: caption.maxLines,
    outsideGapPx: caption.outsideGap ?? 2,
  });
}

export function formatCaptionLabel(
  baseText: string,
  releaseYear: number | null | undefined,
  showYear: boolean,
): { title: string; yearSuffix: string } {
  const title = baseText.trim();
  if (!title || !showYear || !releaseYear) {
    return { title, yearSuffix: '' };
  }
  return { title, yearSuffix: ` (${releaseYear})` };
}

export function formatYearBadgeText(
  releaseYear: number | null | undefined,
  format: YearBadgeFormat,
  parentheses: boolean,
): { lines: string[]; fullText: string } | null {
  if (!releaseYear || !Number.isFinite(releaseYear)) return null;
  const full = String(Math.round(releaseYear)).padStart(4, '0');
  const first2 = full.slice(0, -2);
  const last2 = full.slice(-2);

  if (format === 'YY_SPLIT') {
    const line1 = parentheses ? `(${first2}` : first2;
    const line2 = parentheses ? `${last2})` : last2;
    return { lines: [line1, line2], fullText: `${line1}\n${line2}` };
  }
  if (format === 'YY') {
    const short = `’${last2}`;
    const text = parentheses ? `(${short})` : short;
    return { lines: [text], fullText: text };
  }
  const text = parentheses ? `(${full})` : full;
  return { lines: [text], fullText: text };
}

export function getYearBadgeAlignment(position: YearBadgePosition): {
  horizontal: 'left' | 'center' | 'right';
  vertical: 'top' | 'center' | 'bottom';
  fullSlot: boolean;
} {
  if (position === 'full-slot') {
    return { horizontal: 'center', vertical: 'center', fullSlot: true };
  }
  const [vert, horiz] =
    position === 'center'
      ? (['center', 'center'] as const)
      : (position.split('-') as ['top' | 'center' | 'bottom', 'left' | 'center' | 'right']);
  return {
    horizontal: horiz,
    vertical: vert,
    fullSlot: false,
  };
}

export function hasStyleOverride(override: SlotStyleOverride): boolean {
  return Object.keys(override).some((key) => {
    const val = override[key as keyof SlotStyleOverride];
    if (val === undefined) return false;
    if (typeof val === 'object' && val !== null) {
      return Object.keys(val).length > 0;
    }
    return true;
  });
}

function sanitizeRawCss(css: string): string {
  // Evita breakout dal tag <style>
  return css.replace(/<\s*\/\s*style/gi, '').replace(/<!--/g, '');
}

function extractSafeGoogleFontsImport(statement: string): string | null {
  const match = statement.match(
    /^@import\s+(?:url\(\s*(?:'([^']+)'|"([^"]+)"|([^)'"\s]+))\s*\)|'([^']+)'|"([^"]+)")[^;]*$/i,
  );
  if (!match) return null;
  const rawUrl = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5] ?? '').trim();
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' && parsed.hostname === 'fonts.googleapis.com') {
      const safeHref = parsed.href.replace(/'/g, '%27');
      return `@import url('${safeHref}');`;
    }
  } catch {
    return null;
  }
  return null;
}

function prefixSingleSelector(selector: string, scopeSelector: string): string {
  const trimmed = selector.trim();
  if (!trimmed) return '';
  if (trimmed === ':root' || trimmed === 'html' || trimmed === 'body') {
    return scopeSelector;
  }
  if (trimmed.startsWith(scopeSelector)) {
    return trimmed;
  }
  if (trimmed.includes('.collage-root')) {
    return trimmed.replace(/\.collage-root/g, scopeSelector);
  }
  return `${scopeSelector} ${trimmed}`;
}

function scopeCssBlockInternal(
  rawCss: string,
  scopeSelector: string,
  importsOut: string[],
): string {
  const clean = sanitizeRawCss(rawCss)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  if (!clean) return '';

  let result = '';
  let i = 0;

  while (i < clean.length) {
    while (i < clean.length && /\s/.test(clean[i]!)) i++;
    if (i >= clean.length) break;

    // Intercetta statement @-rule terminati da ';' (es. @import, @charset, @namespace)
    // rispettando virgolette e parentesi così i ';' dentro wght@400;700 non troncato l'URL.
    if (clean[i] === '@') {
      let j = i;
      let quote: string | null = null;
      let parenDepth = 0;
      let found: ';' | '{' | null = null;

      while (j < clean.length) {
        const ch = clean[j]!;
        if (quote) {
          if (ch === '\\') {
            j += 2;
            continue;
          }
          if (ch === quote) quote = null;
        } else {
          if (ch === "'" || ch === '"') quote = ch;
          else if (ch === '(') parenDepth++;
          else if (ch === ')' && parenDepth > 0) parenDepth--;
          else if (ch === ';' && parenDepth === 0) {
            found = ';';
            break;
          } else if (ch === '{' && parenDepth === 0) {
            found = '{';
            break;
          }
        }
        j++;
      }

      if (found === ';') {
        const stmt = clean.slice(i, j).trim();
        const safeImport = extractSafeGoogleFontsImport(stmt);
        if (safeImport && !importsOut.includes(safeImport)) {
          importsOut.push(safeImport);
        }
        i = j + 1;
        continue;
      }

      if (found === null) break;

      const header = clean.slice(i, j).trim();
      let depth = 1;
      let k = j + 1;
      while (k < clean.length && depth > 0) {
        if (clean[k] === '{') depth++;
        else if (clean[k] === '}') depth--;
        k++;
      }
      const body = clean.slice(j + 1, k - 1).trim();
      i = k;

      if (!header || !body) continue;
      const lowerHeader = header.toLowerCase();
      if (
        lowerHeader.startsWith('@media') ||
        lowerHeader.startsWith('@supports') ||
        lowerHeader.startsWith('@container')
      ) {
        result += `${header} { ${scopeCssBlockInternal(body, scopeSelector, importsOut)} }\n`;
      } else if (lowerHeader.startsWith('@keyframes')) {
        result += `${header} { ${body} }\n`;
      }
      // Ignora altri at-rule con blocco (@font-face arbitrari, ecc.)
      continue;
    }

    const braceOpen = clean.indexOf('{', i);
    if (braceOpen === -1) break;

    const header = clean.slice(i, braceOpen).trim();
    let depth = 1;
    let j = braceOpen + 1;
    while (j < clean.length && depth > 0) {
      if (clean[j] === '{') depth++;
      else if (clean[j] === '}') depth--;
      j++;
    }
    const body = clean.slice(braceOpen + 1, j - 1).trim();
    i = j;

    if (!header || !body) continue;

    const prefixedSelectors = header
      .split(',')
      .map((s) => prefixSingleSelector(s, scopeSelector))
      .filter(Boolean)
      .join(', ');

    if (prefixedSelectors) {
      result += `${prefixedSelectors} { ${body} }\n`;
    }
  }

  return result.trim();
}

/**
 * Prefissa ricorsivamente i selettori CSS all'interno di scopeSelector in modo che
 * le regole custom dell'utente non possano mai alterare la UI dell'editor e restino
 * compatibili con SVG foreignObject in html-to-image.
 */
export function scopeCssBlock(rawCss: string, scopeSelector: string): string {
  const imports: string[] = [];
  const rules = scopeCssBlockInternal(rawCss, scopeSelector, imports);
  return [...imports, rules].filter(Boolean).join('\n');
}

export function buildScopedCss(
  scopeSelector: string,
  globalCustomCss: string,
  slotCssEntries: Array<{ slotId: string; css: string }>,
): string {
  const imports: string[] = [];
  const chunks: string[] = [];

  const scopedGlobal = scopeCssBlockInternal(globalCustomCss, scopeSelector, imports);
  if (scopedGlobal) chunks.push(scopedGlobal);

  for (const entry of slotCssEntries) {
    const raw = sanitizeRawCss(entry.css).trim();
    if (!raw) continue;

    const safeId = entry.slotId.replace(/"/g, '');
    if (raw.includes('{')) {
      const cellScope = `${scopeSelector} [data-slot-cell="${safeId}"]`;
      const scoped = scopeCssBlockInternal(raw, cellScope, imports);
      if (scoped) chunks.push(scoped);
    } else {
      // Se l'utente scrive solo dichiarazioni (es. "filter: grayscale(1);"), applica allo slot poster
      const slotScope = `${scopeSelector} [data-slot-id="${safeId}"]`;
      chunks.push(`${slotScope} { ${raw} }`);
    }
  }

  if (imports.length > 0) {
    return [imports.join('\n'), ...chunks].filter(Boolean).join('\n\n');
  }
  return chunks.join('\n\n');
}
