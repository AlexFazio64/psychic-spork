export type TmdbAuthType = 'v4_bearer' | 'v3_key';

export interface AppSettings {
  apiKey: string;
  authType: TmdbAuthType;
  primaryLanguage: string;
  secondaryLanguage: string;
  previewQuality: 'balanced' | 'original';
  cacheTtlDays: number;
}

export interface BoxSpacing {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface BorderRadius {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}

export type SizeUnit = 'pct' | 'px';

export type BorderLineStyle = 'none' | 'solid' | 'dashed' | 'dotted' | 'double';

export interface BorderStyle {
  width: number;
  style: BorderLineStyle;
  color: string;
  opacity?: number;
  radius: BorderRadius;
  radiusUnit: SizeUnit;
}

export type BackgroundType =
  | 'solid'
  | 'transparent'
  | 'linear-gradient'
  | 'radial-gradient'
  | 'ambient-blur';

export type DominantColorAlgorithm =
  | 'balanced'
  | 'vibrant'
  | 'kmeans'
  | 'edge'
  | 'median-cut';

export interface BackgroundStyle {
  type: BackgroundType;
  color: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  ambientBlur?: number;
  ambientSaturation?: number;
  ambientBrightness?: number;
  ambientAlgorithm?: DominantColorAlgorithm;
}

export type ShadowPreset =
  | 'none'
  | 'soft'
  | 'medium'
  | 'dramatic'
  | 'inset'
  | 'sharp'
  | 'float'
  | 'glow';

export type ObjectFitMode = 'cover' | 'contain' | 'fill';

export type GridLayoutMode = 'auto' | 'manual';
export type SizingMode = 'fixed-canvas' | 'fixed-slot';
export type SlotFitMode = 'keep-ratio' | 'fill';
export type LastRowAlign = 'start' | 'center' | 'end';

export interface GridConfig {
  layoutMode: GridLayoutMode;
  sizingMode: SizingMode;
  slotFit: SlotFitMode;
  columns: number;
  rows: number;
  canvasWidth: number;
  canvasHeight: number;
  slotWidth: number;
  slotHeight: number;
  slotAspectRatio: string;
  lastRowAlign: LastRowAlign;
}

export type CaptionPlacement = 'inside' | 'outside';
export type CaptionEdge = 'bottom' | 'top';
export type CaptionAlign = 'left' | 'center' | 'right';
export type CaptionFontFamily = string;
export type CaptionFontWeight = 'normal' | 'semibold' | 'bold';
export type CaptionBgMode = 'gradient' | 'solid' | 'none';

export interface CaptionStyle {
  enabled: boolean;
  showYear: boolean;
  placement: CaptionPlacement;
  edge: CaptionEdge;
  align: CaptionAlign;
  fontFamily: CaptionFontFamily;
  fontWeight: CaptionFontWeight;
  italic: boolean;
  uppercase: boolean;
  fontSize: number;
  fontSizeUnit: SizeUnit;
  color: string;
  bgMode: CaptionBgMode;
  bgColor: string;
  bgOpacity: number;
  textShadow: boolean;
  paddingY: number;
  paddingYUnit: SizeUnit;
  maxLines: 1 | 2;
  /** Optional outer caption container controls (used when placement === 'outside') */
  outsideGap?: number;
  paddingX?: number;
  borderRadius?: number;
}

export type YearBadgePosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'full-slot';
export type YearBadgeFormat = 'YYYY' | 'YY_SPLIT' | 'YY';
export type YearBadgeRotation = 0 | 90 | 180 | 270;

export interface YearBadgeStyle {
  enabled: boolean;
  format: YearBadgeFormat;
  rotation: YearBadgeRotation;
  parentheses: boolean;
  position: YearBadgePosition;
  fontFamily: CaptionFontFamily;
  fontWeight: CaptionFontWeight;
  italic: boolean;
  fontSize: number;
  fontSizeUnit: SizeUnit;
  letterSpacing: number;
  color: string;
  textOpacity: number;
  bgColor: string;
  bgOpacity: number;
  paddingX: number;
  paddingY: number;
  paddingUnit: SizeUnit;
  offsetX: number;
  offsetY: number;
  offsetUnit: SizeUnit;
  borderRadius: number;
  borderRadiusUnit: SizeUnit;
}

export interface GlobalStyle {
  background: BackgroundStyle;
  outerPadding: BoxSpacing;
  outerPaddingUnit: SizeUnit;
  gapX: number;
  gapY: number;
  gapUnit: SizeUnit;
  slotBackground: BackgroundStyle;
  slotPadding: BoxSpacing;
  slotPaddingUnit: SizeUnit;
  border: BorderStyle;
  shadow: ShadowPreset;
  opacity: number;
  objectFit: ObjectFitMode;
  objectPosition: string;
  caption: CaptionStyle;
  yearBadge: YearBadgeStyle;
  transform?: import('./transform.ts').CanvasTransform;
  customCss: string;
}

export interface SlotStyleOverride {
  slotBackground?: Partial<BackgroundStyle>;
  slotPadding?: Partial<BoxSpacing>;
  slotPaddingUnit?: SizeUnit;
  border?: {
    width?: number;
    style?: BorderLineStyle;
    color?: string;
    opacity?: number;
    radius?: Partial<BorderRadius>;
    radiusUnit?: SizeUnit;
  };
  shadow?: ShadowPreset;
  opacity?: number;
  objectFit?: ObjectFitMode;
  objectPosition?: string;
  zoom?: number;
  rotation?: number;
  caption?: Partial<CaptionStyle>;
  yearBadge?: Partial<YearBadgeStyle>;
  captionText?: string;
}

export type ImageKind = 'tmdb' | 'local' | 'remote';
export type ImageCategory = 'poster' | 'backdrop' | 'square' | 'other';
export type CorsStatus = 'ok' | 'blocked' | 'unknown' | 'error';

export interface ImageSource {
  kind: ImageKind;
  category: ImageCategory;
  filePath?: string;
  localAssetId?: string;
  localFileName?: string;
  embeddedDataUrl?: string;
  url: string;
  previewUrl?: string;
  width: number;
  height: number;
  aspectRatio: number;
  language?: string | null;
  corsStatus?: CorsStatus;
}

export interface TmdbMovieRef {
  id: number;
  title: string;
  originalTitle: string;
  releaseYear: number | null;
  originalLanguage: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  runtime?: number | null;
}

export type SlotStatus = 'confirmed' | 'skipped' | 'placeholder' | 'manual' | 'not_found';

export interface SlotItem {
  slotId: string;
  rawQuery: string;
  status: SlotStatus;
  tmdb: TmdbMovieRef | null;
  image: ImageSource | null;
  styleOverride: SlotStyleOverride;
  customCss: string;
}

export type BatchRowStatus = 'pending' | 'skipped' | 'confirmed' | 'not_found' | 'manual';

export interface BatchRow {
  id: string;
  rawQuery: string;
  parsedTitle: string;
  parsedYear: number | null;
  status: BatchRowStatus;
  linkedSlotId?: string | null;
  lastError?: string | null;
}

export interface Project {
  schemaVersion: 1;
  id: string;
  name: string;
  updatedAt: string;
  grid: GridConfig;
  globalStyle: GlobalStyle;
  items: SlotItem[];
  batchQueue: BatchRow[];
}

export interface ProjectIndexEntry {
  id: string;
  name: string;
  updatedAt: string;
  itemCount: number;
}

export interface ProjectsIndex {
  activeProjectId: string | null;
  projects: ProjectIndexEntry[];
}

export interface TmdbSearchCandidate {
  id: number;
  title: string;
  originalTitle: string;
  releaseDate: string;
  releaseYear: number | null;
  originalLanguage: string;
  overview: string;
  popularity: number;
  voteAverage: number;
  posterPath: string | null;
  backdropPath: string | null;
  matchScore: number;
  matchedIn: ('primary' | 'secondary')[];
}

export interface TmdbImageCandidate {
  filePath: string;
  kind: 'poster' | 'backdrop';
  category: ImageCategory;
  width: number;
  height: number;
  aspectRatio: number;
  aspectRatioLabel: string;
  language: string | null;
  isTextless: boolean;
  voteAverage: number;
  voteCount: number;
  thumbUrl: string;
  previewUrl: string;
  originalUrl: string;
}

export interface StorageStats {
  localStorageBytes: number;
  apiCacheCount: number;
  apiCacheBytes: number;
  imageCacheCount: number;
  imageCacheBytes: number;
  localAssetsCount: number;
  localAssetsBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

export function createDefaultSettings(): AppSettings {
  return {
    apiKey: '',
    authType: 'v4_bearer',
    primaryLanguage: 'it-IT',
    secondaryLanguage: 'en-US',
    previewQuality: 'balanced',
    cacheTtlDays: 7,
  };
}

export function createUniformSpacing(value: number): BoxSpacing {
  return { top: value, right: value, bottom: value, left: value };
}

export function createUniformRadius(value: number): BorderRadius {
  return { topLeft: value, topRight: value, bottomRight: value, bottomLeft: value };
}

export function createDefaultCaptionStyle(): CaptionStyle {
  return {
    enabled: false,
    showYear: false,
    placement: 'inside',
    edge: 'bottom',
    align: 'center',
    fontFamily: 'sans',
    fontWeight: 'semibold',
    italic: false,
    uppercase: false,
    fontSize: 3.2,
    fontSizeUnit: 'pct',
    color: '#f5f2eb',
    bgMode: 'gradient',
    bgColor: '#0a0a0d',
    bgOpacity: 0.84,
    textShadow: true,
    paddingY: 2,
    paddingYUnit: 'pct',
    maxLines: 2,
  };
}

export function createDefaultYearBadgeStyle(): YearBadgeStyle {
  return {
    enabled: false,
    format: 'YYYY',
    rotation: 0,
    parentheses: false,
    position: 'top-right',
    fontFamily: 'mono',
    fontWeight: 'bold',
    italic: false,
    fontSize: 4.5,
    fontSizeUnit: 'pct',
    letterSpacing: 0.04,
    color: '#f5f2eb',
    textOpacity: 1,
    bgColor: '#0a0a0d',
    bgOpacity: 0.72,
    paddingX: 2.2,
    paddingY: 1.2,
    paddingUnit: 'pct',
    offsetX: 3,
    offsetY: 3,
    offsetUnit: 'pct',
    borderRadius: 1.2,
    borderRadiusUnit: 'pct',
  };
}

export function createDefaultGlobalStyle(): GlobalStyle {
  return {
    background: {
      type: 'solid',
      color: '#101012',
      gradientFrom: '#101012',
      gradientTo: '#221f1a',
      gradientAngle: 145,
    },
    outerPadding: createUniformSpacing(6),
    outerPaddingUnit: 'pct',
    gapX: 3,
    gapY: 3,
    gapUnit: 'pct',
    slotBackground: {
      type: 'solid',
      color: '#1a1a1f',
      gradientFrom: '#1a1a1f',
      gradientTo: '#2a2621',
      gradientAngle: 180,
    },
    slotPadding: createUniformSpacing(0),
    slotPaddingUnit: 'pct',
    border: {
      width: 0,
      style: 'solid',
      color: '#e2a43b',
      radius: createUniformRadius(1.5),
      radiusUnit: 'pct',
    },
    shadow: 'soft',
    opacity: 1,
    objectFit: 'cover',
    objectPosition: 'center center',
    caption: createDefaultCaptionStyle(),
    yearBadge: createDefaultYearBadgeStyle(),
    customCss: '',
  };
}

export function createDefaultGrid(): GridConfig {
  return {
    layoutMode: 'auto',
    sizingMode: 'fixed-canvas',
    slotFit: 'keep-ratio',
    columns: 4,
    rows: 2,
    canvasWidth: 2560,
    canvasHeight: 1440,
    slotWidth: 400,
    slotHeight: 600,
    slotAspectRatio: '2:3',
    lastRowAlign: 'start',
  };
}

export function createEmptySlot(
  rawQuery = '',
  status: SlotStatus = 'placeholder',
): SlotItem {
  return {
    slotId: createId('slot'),
    rawQuery,
    status,
    tmdb: null,
    image: null,
    styleOverride: {},
    customCss: '',
  };
}

export function createDefaultProject(name = 'Nuovo collage'): Project {
  return {
    schemaVersion: 1,
    id: createId('proj'),
    name,
    updatedAt: new Date().toISOString(),
    grid: createDefaultGrid(),
    globalStyle: createDefaultGlobalStyle(),
    items: [],
    batchQueue: [],
  };
}
