import { z } from 'zod';
import {
  createDefaultGlobalStyle,
  createDefaultGrid,
  type Project,
} from './types.ts';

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
  radius: borderRadiusSchema,
});

const backgroundStyleSchema = z.object({
  type: z.enum(['solid', 'transparent', 'linear-gradient', 'radial-gradient']),
  color: z.string().max(120),
  gradientFrom: z.string().max(120),
  gradientTo: z.string().max(120),
  gradientAngle: z.number().finite().min(0).max(360),
});

const shadowPresetSchema = z.enum(['none', 'soft', 'medium', 'dramatic', 'inset']);
const objectFitSchema = z.enum(['cover', 'contain', 'fill']);

const captionStyleSchema = z.object({
  enabled: z.boolean(),
  position: z.enum(['bottom', 'overlay-bottom', 'top']),
  showYear: z.boolean(),
  fontSize: z.number().finite().min(6).max(240),
  color: z.string().max(120),
  background: z.string().max(120),
});

const gridConfigSchema = z.object({
  sizingMode: z.enum(['fixed-canvas', 'fixed-slot', 'auto-fit']),
  columns: z.number().int().min(1).max(40),
  rows: z.number().int().min(1).max(40),
  canvasWidth: z.number().finite().min(100).max(16384),
  canvasHeight: z.number().finite().min(100).max(16384),
  slotWidth: z.number().finite().min(40).max(8192),
  slotHeight: z.number().finite().min(40).max(8192),
  targetAspectRatio: z.string().min(1).max(32),
  slotAspectRatio: z.string().min(1).max(32),
});

const globalStyleSchema = z.object({
  background: backgroundStyleSchema,
  outerPadding: boxSpacingSchema,
  gapX: z.number().finite().min(0).max(500),
  gapY: z.number().finite().min(0).max(500),
  slotBackground: backgroundStyleSchema,
  slotPadding: boxSpacingSchema,
  border: borderStyleSchema,
  shadow: shadowPresetSchema,
  opacity: z.number().finite().min(0).max(1),
  objectFit: objectFitSchema,
  objectPosition: z.string().max(64),
  caption: captionStyleSchema,
  customCssEnabled: z.boolean(),
  customCss: z.string().max(50_000),
});

const slotStyleOverrideSchema = z.object({
  slotBackground: backgroundStyleSchema.partial().optional(),
  slotPadding: boxSpacingSchema.partial().optional(),
  border: z
    .object({
      width: z.number().finite().min(0).max(200).optional(),
      style: borderLineStyleSchema.optional(),
      color: z.string().max(120).optional(),
      radius: borderRadiusSchema.partial().optional(),
    })
    .optional(),
  shadow: shadowPresetSchema.optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  objectFit: objectFitSchema.optional(),
  objectPosition: z.string().max(64).optional(),
  zoom: z.number().finite().min(0.2).max(5).optional(),
  rotation: z.number().finite().min(-180).max(180).optional(),
  caption: captionStyleSchema.partial().optional(),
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

  return { ok: true, project: parsed.data };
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
