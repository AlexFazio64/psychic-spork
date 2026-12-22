import type {
  BackgroundStyle,
  BorderRadius,
  BorderStyle,
  BoxSpacing,
  CaptionStyle,
  GlobalStyle,
  ObjectFitMode,
  ShadowPreset,
  SlotStyleOverride,
} from './types.ts';

export interface ResolvedSlotStyle {
  slotBackground: BackgroundStyle;
  slotPadding: BoxSpacing;
  border: BorderStyle;
  shadow: ShadowPreset;
  opacity: number;
  objectFit: ObjectFitMode;
  objectPosition: string;
  zoom: number;
  rotation: number;
  caption: CaptionStyle;
  captionText?: string;
}

export function resolveSlotStyle(
  globalStyle: GlobalStyle,
  override: SlotStyleOverride,
): ResolvedSlotStyle {
  return {
    slotBackground: {
      ...globalStyle.slotBackground,
      ...override.slotBackground,
    },
    slotPadding: {
      ...globalStyle.slotPadding,
      ...override.slotPadding,
    },
    border: {
      width: override.border?.width ?? globalStyle.border.width,
      style: override.border?.style ?? globalStyle.border.style,
      color: override.border?.color ?? globalStyle.border.color,
      radius: {
        ...globalStyle.border.radius,
        ...override.border?.radius,
      },
    },
    shadow: override.shadow ?? globalStyle.shadow,
    opacity: override.opacity ?? globalStyle.opacity,
    objectFit: override.objectFit ?? globalStyle.objectFit,
    objectPosition: override.objectPosition ?? globalStyle.objectPosition,
    zoom: override.zoom ?? 1,
    rotation: override.rotation ?? 0,
    caption: {
      ...globalStyle.caption,
      ...override.caption,
    },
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
    case 'solid':
    default:
      return bg.color;
  }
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
      return '0 8px 24px rgba(0, 0, 0, 0.35)';
    case 'medium':
      return '0 14px 36px rgba(0, 0, 0, 0.5)';
    case 'dramatic':
      return '0 24px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.06)';
    case 'inset':
      return 'inset 0 0 24px rgba(0, 0, 0, 0.6)';
    case 'none':
    default:
      return 'none';
  }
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

/**
 * Prefissa ricorsivamente i selettori CSS all'interno di scopeSelector in modo che
 * le regole custom dell'utente non possano mai alterare la UI dell'editor e restino
 * compatibili con SVG foreignObject in html-to-image.
 */
export function scopeCssBlock(rawCss: string, scopeSelector: string): string {
  const clean = sanitizeRawCss(rawCss)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  if (!clean) return '';

  let result = '';
  let i = 0;

  while (i < clean.length) {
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

    if (header.startsWith('@')) {
      const lowerHeader = header.toLowerCase();
      if (lowerHeader.startsWith('@media') || lowerHeader.startsWith('@supports') || lowerHeader.startsWith('@container')) {
        result += `${header} { ${scopeCssBlock(body, scopeSelector)} }\n`;
      } else if (lowerHeader.startsWith('@keyframes')) {
        result += `${header} { ${body} }\n`;
      }
      // Ignora @import/@font-face arbitrari per sicurezza e prevedibilità in export offline
      continue;
    }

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

export function buildScopedCss(
  scopeSelector: string,
  globalCustomCss: string,
  slotCssEntries: Array<{ slotId: string; css: string }>,
  enabled: boolean,
): string {
  if (!enabled) return '';

  const chunks: string[] = [];
  const scopedGlobal = scopeCssBlock(globalCustomCss, scopeSelector);
  if (scopedGlobal) chunks.push(scopedGlobal);

  for (const entry of slotCssEntries) {
    const raw = sanitizeRawCss(entry.css).trim();
    if (!raw) continue;

    const slotScope = `${scopeSelector} [data-slot-id="${entry.slotId.replace(/"/g, '')}"]`;
    if (raw.includes('{')) {
      const scoped = scopeCssBlock(raw, slotScope);
      if (scoped) chunks.push(scoped);
    } else {
      // Se l'utente scrive solo dichiarazioni (es. "filter: grayscale(1);"), incapsula automaticamente
      chunks.push(`${slotScope} { ${raw} }`);
    }
  }

  return chunks.join('\n\n');
}
