import { z } from 'zod';
import { isKnownFontId } from './fonts.ts';
import { tryParseLegacyTransformCss } from './transform.ts';
import {
  createDefaultCaptionStyle,
  createDefaultGlobalStyle,
  createDefaultGrid,
  createDefaultYearBadgeStyle,
  type CaptionBgMode,
  type Project,
} from './types.ts';

const sizeUnitSchema = z.enum(['pct', 'px']);

const boxSpacingSchema = z.object({
  top: z.number().finite().min(0).max(2000),
  right: z.number().finite().min(0).max(2000),
  bottom: z.number().finite().min(0).max(2000),
  left: z.number().finite().min(0).max(2000),
});

const borderRadiusSchema = z.object({
  topLeft: z.number().finite().min(0).max(2000),
  topRight: z.number().finite().min(0).max(2000),
  bottomRight: z.number().finite().min(0).max(2000),
  bottomLeft: z.number().finite().min(0).max(2000),
});

const borderLineStyleSchema = z.enum(['none', 'solid', 'dashed', 'dotted', 'double']);

const borderStyleSchema = z.object({
  width: z.number().finite().min(0).max(200),
  style: borderLineStyleSchema,
  color: z.string().max(120),
  opacity: z.number().finite().min(0).max(1).optional(),
  radius: borderRadiusSchema,
  radiusUnit: sizeUnitSchema.default('px'),
});

const backgroundStyleSchema = z.object({
  type: z.enum(['solid', 'transparent', 'linear-gradient', 'radial-gradient', 'ambient-blur']),
  color: z.string().max(120),
  gradientFrom: z.string().max(120),
  gradientTo: z.string().max(120),
  gradientAngle: z.number().finite().min(0).max(360),
  ambientBlur: z.number().finite().min(0).max(100).optional(),
  ambientSaturation: z.number().finite().min(0).max(200).optional(),
  ambientBrightness: z.number().finite().min(20).max(150).optional(),
  ambientAlgorithm: z.enum(['balanced', 'vibrant', 'kmeans', 'edge', 'median-cut']).optional(),
});

const shadowPresetSchema = z.enum([
  'none',
  'soft',
  'medium',
  'dramatic',
  'inset',
  'sharp',
  'float',
  'glow',
]);
const objectFitSchema = z.enum(['cover', 'contain', 'fill']);

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

function parseLegacyCaptionBackground(rawBg: string): {
  bgMode: CaptionBgMode;
  bgColor: string;
  bgOpacity: number;
} {
  const trimmed = rawBg.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') {
    return { bgMode: 'none', bgColor: '#0a0a0d', bgOpacity: 0 };
  }

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)$/,
  );
  if (rgbaMatch && rgbaMatch[1] && rgbaMatch[2] && rgbaMatch[3]) {
    const hex = `#${toHexByte(Number(rgbaMatch[1]))}${toHexByte(Number(rgbaMatch[2]))}${toHexByte(Number(rgbaMatch[3]))}`;
    const alpha =
      rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1;
    if (alpha === 0) {
      return { bgMode: 'none', bgColor: hex, bgOpacity: 0 };
    }
    return { bgMode: 'solid', bgColor: hex, bgOpacity: alpha };
  }

  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1]!;
    const g = trimmed[2]!;
    const b = trimmed[3]!;
    return { bgMode: 'solid', bgColor: `#${r}${r}${g}${g}${b}${b}`, bgOpacity: 1 };
  }

  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return { bgMode: 'solid', bgColor: trimmed, bgOpacity: 1 };
  }

  return { bgMode: 'gradient', bgColor: '#0a0a0d', bgOpacity: 0.84 };
}

const CAPTION_KEYS = [
  'enabled',
  'showYear',
  'placement',
  'edge',
  'align',
  'fontFamily',
  'fontWeight',
  'italic',
  'uppercase',
  'fontSize',
  'fontSizeUnit',
  'color',
  'bgMode',
  'bgColor',
  'bgOpacity',
  'textShadow',
  'paddingY',
  'paddingYUnit',
  'maxLines',
  'outsideGap',
  'paddingX',
  'borderRadius',
] as const;

function migrateCaptionInput(input: unknown, partial: boolean): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = partial ? {} : { ...createDefaultCaptionStyle() };

  // Migrazione legacy v1: position -> placement + edge
  if (typeof src.position === 'string' && src.placement === undefined && src.edge === undefined) {
    if (src.position === 'overlay-bottom') {
      out.placement = 'inside';
      out.edge = 'bottom';
    } else if (src.position === 'bottom') {
      out.placement = 'outside';
      out.edge = 'bottom';
    } else if (src.position === 'top') {
      out.placement = 'outside';
      out.edge = 'top';
    }
  }

  // Migrazione legacy v1: background string -> bgMode + bgColor + bgOpacity
  if (
    typeof src.background === 'string' &&
    src.bgMode === undefined &&
    src.bgColor === undefined &&
    src.bgOpacity === undefined
  ) {
    const parsedBg = parseLegacyCaptionBackground(src.background);
    out.bgMode = parsedBg.bgMode;
    out.bgColor = parsedBg.bgColor;
    out.bgOpacity = parsedBg.bgOpacity;
  }

  for (const key of CAPTION_KEYS) {
    if (src[key] !== undefined) {
      out[key] = src[key];
    }
  }

  // Retrocompatibilità: i progetti salvati senza campi *Unit usavano valori in px
  if (!partial) {
    if (src.fontSize !== undefined && src.fontSizeUnit === undefined) {
      out.fontSizeUnit = 'px';
    }
    if (src.paddingY !== undefined && src.paddingYUnit === undefined) {
      out.paddingYUnit = 'px';
    }
  }

  if (typeof out.fontFamily === 'string' && !isKnownFontId(out.fontFamily)) {
    out.fontFamily = 'sans';
  }

  return out;
}

const baseCaptionStyleSchema = z.object({
  enabled: z.boolean(),
  showYear: z.boolean(),
  placement: z.enum(['inside', 'outside']),
  edge: z.enum(['bottom', 'top']),
  align: z.enum(['left', 'center', 'right']),
  fontFamily: z.string().refine(isKnownFontId, { message: 'Font non supportato' }),
  fontWeight: z.enum(['normal', 'semibold', 'bold']),
  italic: z.boolean(),
  uppercase: z.boolean(),
  fontSize: z.number().finite().min(0.5).max(240),
  fontSizeUnit: sizeUnitSchema,
  color: z.string().max(120),
  bgMode: z.enum(['gradient', 'solid', 'none']),
  bgColor: z.string().max(120),
  bgOpacity: z.number().finite().min(0).max(1),
  textShadow: z.boolean(),
  paddingY: z.number().finite().min(0).max(120),
  paddingYUnit: sizeUnitSchema,
  maxLines: z.union([z.literal(1), z.literal(2)]),
  outsideGap: z.number().finite().min(0).max(80).optional(),
  paddingX: z.number().finite().min(0).max(120).optional(),
  borderRadius: z.number().finite().min(0).max(60).optional(),
});

const captionStyleSchema = z.preprocess(
  (val) => migrateCaptionInput(val, false),
  baseCaptionStyleSchema,
);

const captionStyleOverrideSchema = z.preprocess(
  (val) => (val === undefined ? undefined : migrateCaptionInput(val, true)),
  baseCaptionStyleSchema.partial().optional(),
);

function migrateGridInput(input: unknown): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  const src = input as Record<string, unknown>;
  const defaults = createDefaultGrid();
  const rawSizing = src.sizingMode;

  let layoutMode: 'auto' | 'manual' =
    src.layoutMode === 'auto' || src.layoutMode === 'manual' ? src.layoutMode : defaults.layoutMode;
  let sizingMode: 'fixed-canvas' | 'fixed-slot' =
    rawSizing === 'fixed-slot' ? 'fixed-slot' : 'fixed-canvas';
  let slotFit: 'keep-ratio' | 'fill' =
    src.slotFit === 'keep-ratio' || src.slotFit === 'fill' ? src.slotFit : defaults.slotFit;

  // Migrazione legacy: il vecchio sizingMode='auto-fit' equivale a layoutMode='auto' + fixed-canvas + keep-ratio
  if (rawSizing === 'auto-fit') {
    layoutMode = 'auto';
    sizingMode = 'fixed-canvas';
    slotFit = 'keep-ratio';
  } else if (src.layoutMode === undefined) {
    if (rawSizing === 'fixed-canvas') {
      layoutMode = 'manual';
      slotFit = src.slotFit === 'keep-ratio' ? 'keep-ratio' : 'fill';
    } else if (rawSizing === 'fixed-slot') {
      layoutMode = 'manual';
      slotFit = 'keep-ratio';
    }
  }

  return {
    layoutMode,
    sizingMode,
    slotFit,
    columns: src.columns ?? defaults.columns,
    rows: src.rows ?? defaults.rows,
    canvasWidth: src.canvasWidth ?? defaults.canvasWidth,
    canvasHeight: src.canvasHeight ?? defaults.canvasHeight,
    slotWidth: src.slotWidth ?? defaults.slotWidth,
    slotHeight: src.slotHeight ?? defaults.slotHeight,
    slotAspectRatio: src.slotAspectRatio ?? defaults.slotAspectRatio,
    lastRowAlign: src.lastRowAlign ?? defaults.lastRowAlign,
  };
}

const baseGridConfigSchema = z.object({
  layoutMode: z.enum(['auto', 'manual']),
  sizingMode: z.enum(['fixed-canvas', 'fixed-slot']),
  slotFit: z.enum(['keep-ratio', 'fill']),
  columns: z.number().int().min(1).max(40),
  rows: z.number().int().min(1).max(40),
  canvasWidth: z.number().finite().min(100).max(16384),
  canvasHeight: z.number().finite().min(100).max(16384),
  slotWidth: z.number().finite().min(40).max(8192),
  slotHeight: z.number().finite().min(40).max(8192),
  slotAspectRatio: z.string().min(1).max(32),
  lastRowAlign: z.enum(['start', 'center', 'end']).default('start'),
});

const gridConfigSchema = z.preprocess(migrateGridInput, baseGridConfigSchema);

const yearBadgeSchema = z.object({
  enabled: z.boolean(),
  format: z.enum(['YYYY', 'YY_SPLIT', 'YY']),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  parentheses: z.boolean(),
  position: z.enum([
    'top-left',
    'top-center',
    'top-right',
    'center-left',
    'center',
    'center-right',
    'bottom-left',
    'bottom-center',
    'bottom-right',
    'full-slot',
  ]),
  fontFamily: z.string().refine(isKnownFontId, { message: 'Font non supportato' }),
  fontWeight: z.enum(['normal', 'semibold', 'bold']),
  italic: z.boolean(),
  fontSize: z.number().finite().min(0.5).max(320),
  fontSizeUnit: sizeUnitSchema,
  letterSpacing: z.number().finite().min(-0.1).max(0.6),
  color: z.string().max(120),
  textOpacity: z.number().finite().min(0).max(1),
  bgColor: z.string().max(120),
  bgOpacity: z.number().finite().min(0).max(1),
  paddingX: z.number().finite().min(0).max(200),
  paddingY: z.number().finite().min(0).max(200),
  paddingUnit: sizeUnitSchema,
  offsetX: z.number().finite().min(-100).max(400),
  offsetY: z.number().finite().min(-100).max(400),
  offsetUnit: sizeUnitSchema,
  borderRadius: z.number().finite().min(0).max(200),
  borderRadiusUnit: sizeUnitSchema,
});

const canvasTransformSchema = z.object({
  preset: z.enum(['none', 'isometric', 'tilt-left', 'tilt-right', 'rotate-tilt', 'custom']),
  rotateX: z.number().finite().min(-75).max(75),
  rotateY: z.number().finite().min(-75).max(75),
  rotateZ: z.number().finite().min(-180).max(180),
  axisX: z.number().finite().min(-10).max(10).optional(),
  axisY: z.number().finite().min(-10).max(10).optional(),
  axisZ: z.number().finite().min(-10).max(10).optional(),
  angle: z.number().finite().min(-180).max(180).optional(),
});

const globalStyleSchema = z.object({
  background: backgroundStyleSchema,
  outerPadding: boxSpacingSchema,
  outerPaddingUnit: sizeUnitSchema.default('px'),
  gapX: z.number().finite().min(0).max(500),
  gapY: z.number().finite().min(0).max(500),
  gapUnit: sizeUnitSchema.default('px'),
  slotBackground: backgroundStyleSchema,
  slotPadding: boxSpacingSchema,
  slotPaddingUnit: sizeUnitSchema.default('px'),
  border: borderStyleSchema,
  shadow: shadowPresetSchema,
  opacity: z.number().finite().min(0).max(1),
  objectFit: objectFitSchema,
  objectPosition: z.string().max(64),
  caption: captionStyleSchema,
  yearBadge: yearBadgeSchema.default(() => createDefaultYearBadgeStyle()),
  transform: canvasTransformSchema.optional(),
  customCss: z.string().max(50_000).default(''),
});

const slotStyleOverrideSchema = z.object({
  slotBackground: backgroundStyleSchema.partial().optional(),
  slotPadding: boxSpacingSchema.partial().optional(),
  slotPaddingUnit: sizeUnitSchema.optional(),
  border: z
    .object({
      width: z.number().finite().min(0).max(200).optional(),
      style: borderLineStyleSchema.optional(),
      color: z.string().max(120).optional(),
      opacity: z.number().finite().min(0).max(1).optional(),
      radius: borderRadiusSchema.partial().optional(),
      radiusUnit: sizeUnitSchema.optional(),
    })
    .optional(),
  shadow: shadowPresetSchema.optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  objectFit: objectFitSchema.optional(),
  objectPosition: z.string().max(64).optional(),
  zoom: z.number().finite().min(0.2).max(5).optional(),
  rotation: z.number().finite().min(-180).max(180).optional(),
  caption: captionStyleOverrideSchema,
  yearBadge: yearBadgeSchema.partial().optional(),
  captionText: z.string().max(240).optional(),
});

const imageSourceSchema = z.object({
  kind: z.enum(['tmdb', 'local', 'remote']),
  category: z.enum(['poster', 'backdrop', 'square', 'other']),
  filePath: z.string().max(512).optional(),
  localAssetId: z.string().max(128).optional(),
  localFileName: z.string().max(260).optional(),
  embeddedDataUrl: z.string().optional(),
  url: z.string().max(2048),
  previewUrl: z.string().max(2048).optional(),
  width: z.number().finite().min(0).max(40000),
  height: z.number().finite().min(0).max(40000),
  aspectRatio: z.number().finite().min(0).max(100),
  language: z.string().max(16).nullable().optional(),
  corsStatus: z.enum(['ok', 'blocked', 'unknown', 'error']).optional(),
});

const tmdbMovieRefSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().max(500),
  originalTitle: z.string().max(500),
  releaseYear: z.number().int().min(1870).max(2100).nullable(),
  originalLanguage: z.string().max(16),
  posterPath: z.string().max(512).nullable().optional(),
  backdropPath: z.string().max(512).nullable().optional(),
  runtime: z.number().int().min(0).max(10000).nullable().optional(),
});

const slotItemSchema = z.object({
  slotId: z.string().min(1).max(128),
  rawQuery: z.string().max(500),
  status: z.enum(['confirmed', 'skipped', 'placeholder', 'manual', 'not_found']),
  tmdb: tmdbMovieRefSchema.nullable(),
  image: imageSourceSchema.nullable(),
  styleOverride: slotStyleOverrideSchema,
  customCss: z.string().max(20_000),
});

const batchRowSchema = z.object({
  id: z.string().min(1).max(128),
  rawQuery: z.string().max(500),
  parsedTitle: z.string().max(500),
  parsedYear: z.number().int().min(1870).max(2100).nullable(),
  status: z.enum(['pending', 'skipped', 'confirmed', 'not_found', 'manual']),
  linkedSlotId: z.string().max(128).nullable().optional(),
  lastError: z.string().max(500).nullable().optional(),
});

export const projectSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(200),
  updatedAt: z.string().min(1).max(64),
  grid: gridConfigSchema.default(() => createDefaultGrid()),
  globalStyle: globalStyleSchema.default(() => createDefaultGlobalStyle()),
  items: z.array(slotItemSchema).default([]),
  batchQueue: z.array(batchRowSchema).default([]),
});

export type ParseProjectResult =
  | { ok: true; project: Project }
  | { ok: false; error: string };

/**
 * Valida e normalizza un oggetto/stringa JSON in un Project tipizzato.
 * Rifiuta schemi non conformi e scarta automaticamente eventuali chiavi sconosciute
 * (inclusi eventuali campi sensibili come apiKey/authType).
 */
export function parseProjectJson(input: unknown): ParseProjectResult {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, error: 'File JSON non valido: errore di sintassi.' };
    }
  }

  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join('.') || 'radice';
    const message = firstIssue?.message || 'struttura non valida';
    return {
      ok: false,
      error: `Schema progetto non valido (${path}): ${message}`,
    };
  }

  const project = parsed.data;
  if (!project.globalStyle.transform && project.globalStyle.customCss) {
    const migrated = tryParseLegacyTransformCss(project.globalStyle.customCss);
    if (migrated) {
      project.globalStyle.transform = migrated;
    }
  }

  return { ok: true, project };
}

/**
 * Restituisce una copia pulita del progetto priva di campi sconosciuti o credenziali BYOK.
 */
export function sanitizeProjectForExport(project: Project): Project {
  const parsed = projectSchema.parse(project);
  return {
    schemaVersion: 1,
    id: parsed.id,
    name: parsed.name,
    updatedAt: parsed.updatedAt,
    grid: parsed.grid,
    globalStyle: parsed.globalStyle,
    items: parsed.items,
    batchQueue: parsed.batchQueue,
  };
}
