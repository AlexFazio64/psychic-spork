import type { DominantColorAlgorithm } from './types.ts';

export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export interface DominantColor extends HslColor, RgbColor {
  hex: string;
}

export interface DominantColorAlgorithmOption {
  value: DominantColorAlgorithm;
  label: string;
  description: string;
}

export const DOMINANT_COLOR_ALGORITHMS: readonly DominantColorAlgorithmOption[] = [
  {
    value: 'balanced',
    label: 'Bilanciato (media HSL)',
    description: 'Media pesata per saturazione e luminosità media.',
  },
  {
    value: 'vibrant',
    label: 'Vivace (accenti)',
    description: 'Enfatizza i colori più saturi per un effetto più energico.',
  },
  {
    value: 'kmeans',
    label: 'Cluster (K-Means)',
    description: 'Isola un colore reale della locandina evitando toni spenti.',
  },
  {
    value: 'edge',
    label: 'Bordo (perimetro)',
    description: 'Pesa i bordi del poster per estenderlo nello sfondo.',
  },
  {
    value: 'median-cut',
    label: 'Scuro / Moody (Median Cut)',
    description: 'Quantizza i colori e sceglie il gruppo più popoloso.',
  },
];

export function getDominantColorAlgorithmHint(algorithm: DominantColorAlgorithm): string {
  return (
    DOMINANT_COLOR_ALGORITHMS.find((opt) => opt.value === algorithm)?.description ??
    DOMINANT_COLOR_ALGORITHMS[0]!.description
  );
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g).toString(16).padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`;
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  if (d === 0) {
    return { h: 0, s: 0, l };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) / 6;
  } else {
    h = ((rn - gn) / d + 4) / 6;
  }

  return { h: h * 360, s, l };
}

function finalizeDominantColor(r: number, g: number, b: number): DominantColor {
  const rr = Math.max(0, Math.min(255, Math.round(r)));
  const gg = Math.max(0, Math.min(255, Math.round(g)));
  const bb = Math.max(0, Math.min(255, Math.round(b)));
  const hsl = rgbToHsl(rr, gg, bb);
  return { ...hsl, r: rr, g: gg, b: bb, hex: rgbToHex(rr, gg, bb) };
}

function collectOpaquePixels(data: Uint8ClampedArray): Array<[number, number, number]> {
  const pixels: Array<[number, number, number]> = [];
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    pixels.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
  }
  return pixels;
}

function computeBalanced(data: Uint8ClampedArray): DominantColor | null {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let weightSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const hsl = rgbToHsl(r, g, b);
    // Favorisce pixel moderatamente saturi e né troppo scuri né troppo chiari
    const weight = 0.25 + hsl.s * (1 - Math.abs(hsl.l - 0.5) * 1.4);
    sumR += r * weight;
    sumG += g * weight;
    sumB += b * weight;
    weightSum += weight;
  }

  if (weightSum <= 0) return null;
  return finalizeDominantColor(sumR / weightSum, sumG / weightSum, sumB / weightSum);
}

function computeVibrant(data: Uint8ClampedArray): DominantColor | null {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let weightSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const hsl = rgbToHsl(r, g, b);
    const lFactor = Math.max(0, 1 - Math.abs(hsl.l - 0.5) * 1.9);
    const weight = 0.005 + Math.pow(hsl.s, 2.6) * Math.pow(lFactor, 1.6);
    sumR += r * weight;
    sumG += g * weight;
    sumB += b * weight;
    weightSum += weight;
  }

  if (weightSum <= 0) return null;
  return finalizeDominantColor(sumR / weightSum, sumG / weightSum, sumB / weightSum);
}

function computeEdgeWeighted(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): DominantColor | null {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const totalPixels = Math.floor(data.length / 4);
  if (safeW * safeH !== totalPixels) {
    return computeBalanced(data);
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let weightSum = 0;
  const halfW = safeW / 2;
  const halfH = safeH / 2;

  for (let y = 0; y < safeH; y++) {
    const dy = Math.min(y, safeH - 1 - y) / Math.max(0.5, halfH);
    for (let x = 0; x < safeW; x++) {
      const idx = (y * safeW + x) * 4;
      if ((data[idx + 3] ?? 0) < 128) continue;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const dx = Math.min(x, safeW - 1 - x) / Math.max(0.5, halfW);
      const edgeDist = Math.min(dx, dy);
      const edgeW = Math.max(0.05, Math.pow(1 - edgeDist, 2.2));
      const hsl = rgbToHsl(r, g, b);
      const colorW = 0.6 + hsl.s * (1 - Math.abs(hsl.l - 0.5));
      const weight = edgeW * colorW;
      sumR += r * weight;
      sumG += g * weight;
      sumB += b * weight;
      weightSum += weight;
    }
  }

  if (weightSum <= 0) return null;
  return finalizeDominantColor(sumR / weightSum, sumG / weightSum, sumB / weightSum);
}

function computeKMeans(data: Uint8ClampedArray, k = 5): DominantColor | null {
  const pixels = collectOpaquePixels(data);
  if (pixels.length === 0) return null;

  const clusterCount = Math.min(k, pixels.length);
  const step = Math.max(1, Math.floor(pixels.length / clusterCount));
  const centers: Array<[number, number, number]> = Array.from({ length: clusterCount }, (_, i) => {
    const p = pixels[Math.min(i * step + Math.floor(step / 2), pixels.length - 1)]!;
    return [p[0], p[1], p[2]];
  });

  const counts = new Array<number>(clusterCount).fill(0);
  const sumR = new Array<number>(clusterCount).fill(0);
  const sumG = new Array<number>(clusterCount).fill(0);
  const sumB = new Array<number>(clusterCount).fill(0);

  for (let iter = 0; iter < 10; iter++) {
    counts.fill(0);
    sumR.fill(0);
    sumG.fill(0);
    sumB.fill(0);

    for (let i = 0; i < pixels.length; i++) {
      const [r, g, b] = pixels[i]!;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < clusterCount; c++) {
        const [cr, cg, cb] = centers[c]!;
        const dr = r - cr;
        const dg = g - cg;
        const db = b - cb;
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = c;
        }
      }
      counts[bestIdx] = counts[bestIdx]! + 1;
      sumR[bestIdx] = sumR[bestIdx]! + r;
      sumG[bestIdx] = sumG[bestIdx]! + g;
      sumB[bestIdx] = sumB[bestIdx]! + b;
    }

    for (let c = 0; c < clusterCount; c++) {
      const cnt = counts[c]!;
      if (cnt > 0) {
        centers[c] = [sumR[c]! / cnt, sumG[c]! / cnt, sumB[c]! / cnt];
      }
    }
  }

  let bestCluster = 0;
  let bestScore = -1;
  const total = Math.max(1, pixels.length);
  for (let c = 0; c < clusterCount; c++) {
    const cnt = counts[c]!;
    if (cnt === 0) continue;
    const [cr, cg, cb] = centers[c]!;
    const hsl = rgbToHsl(cr, cg, cb);
    const area = cnt / total;
    const lOk = Math.max(0.2, 1 - Math.max(0, Math.abs(hsl.l - 0.45) - 0.25) * 1.4);
    const score = Math.sqrt(area) * (0.2 + hsl.s * 1.2) * lOk;
    if (score > bestScore) {
      bestScore = score;
      bestCluster = c;
    }
  }

  const chosen = centers[bestCluster]!;
  return finalizeDominantColor(chosen[0], chosen[1], chosen[2]);
}

function computeMedianCut(data: Uint8ClampedArray, targetBuckets = 8): DominantColor | null {
  const pixels = collectOpaquePixels(data);
  if (pixels.length === 0) return null;

  const boxes: Array<Array<[number, number, number]>> = [pixels];
  while (boxes.length < targetBuckets) {
    // Sceglie il bucket con l'estensione di canale più ampia
    let splitIdx = -1;
    let splitChannel: 0 | 1 | 2 = 0;
    let maxRange = -1;

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!;
      if (box.length < 2) continue;
      let minR = 255, maxR = 0;
      let minG = 255, maxG = 0;
      let minB = 255, maxB = 0;
      for (let j = 0; j < box.length; j++) {
        const [r, g, b] = box[j]!;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
        if (b < minB) minB = b;
        if (b > maxB) maxB = b;
      }
      const rangeR = maxR - minR;
      const rangeG = maxG - minG;
      const rangeB = maxB - minB;
      const localMax = Math.max(rangeR, rangeG, rangeB);
      if (localMax > maxRange) {
        maxRange = localMax;
        splitIdx = i;
        splitChannel = rangeR >= rangeG && rangeR >= rangeB ? 0 : rangeG >= rangeB ? 1 : 2;
      }
    }

    if (splitIdx === -1 || maxRange <= 0) break;
    const target = boxes.splice(splitIdx, 1)[0]!;
    target.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const mid = Math.floor(target.length / 2);
    boxes.push(target.slice(0, mid), target.slice(mid));
  }

  let largest = boxes[0]!;
  for (let i = 1; i < boxes.length; i++) {
    if (boxes[i]!.length > largest.length) {
      largest = boxes[i]!;
    }
  }

  let sumR = 0, sumG = 0, sumB = 0;
  for (let i = 0; i < largest.length; i++) {
    sumR += largest[i]![0];
    sumG += largest[i]![1];
    sumB += largest[i]![2];
  }
  return finalizeDominantColor(sumR / largest.length, sumG / largest.length, sumB / largest.length);
}

export function computeDominantColorFromPixels(
  data: Uint8ClampedArray,
  algorithm: DominantColorAlgorithm = 'balanced',
  width = 24,
  height = 36,
): DominantColor | null {
  switch (algorithm) {
    case 'vibrant':
      return computeVibrant(data);
    case 'kmeans':
      return computeKMeans(data);
    case 'edge':
      return computeEdgeWeighted(data, width, height);
    case 'median-cut':
      return computeMedianCut(data);
    case 'balanced':
    default:
      return computeBalanced(data);
  }
}

/**
 * Converte HSL in un punteggio scalare ordinabile:
 * i toni neutri (bassa saturazione) vengono raggruppati in coda ordinati per luminosità,
 * i toni saturi seguono la ruota cromatica (hue 0..360).
 */
export function hslToSortScore(hsl: HslColor): number {
  if (hsl.s < 0.14) {
    return 1000 + (1 - hsl.l) * 100;
  }
  return hsl.h + hsl.l * 0.01;
}

const dominantColorCache = new Map<string, DominantColor>();

export function makeDominantColorCacheKey(
  src: string,
  algorithm: DominantColorAlgorithm = 'balanced',
): string {
  return `${algorithm}::${src}`;
}

export function getCachedDominantColor(
  src: string,
  algorithm: DominantColorAlgorithm = 'balanced',
): DominantColor | undefined {
  return dominantColorCache.get(makeDominantColorCacheKey(src, algorithm));
}

export function setCachedDominantColor(
  src: string,
  value: DominantColor | null,
  algorithm: DominantColorAlgorithm = 'balanced',
): void {
  if (!src || !value) return;
  dominantColorCache.set(makeDominantColorCacheKey(src, algorithm), value);
}

export function clearDominantColorCache(): void {
  dominantColorCache.clear();
}

function drawImageToDominantColor(
  img: HTMLImageElement,
  algorithm: DominantColorAlgorithm = 'balanced',
): DominantColor | null {
  try {
    const w = 24;
    const h = 36;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return computeDominantColorFromPixels(data, algorithm, w, h);
  } catch {
    // Canvas tainted (CORS bloccato)
    return null;
  }
}

/**
 * Estrae il colore dominante (RGB + HSL + hex) sul main thread (fallback sicuro).
 * Non memorizza mai `null` in cache così errori temporanei o cache CORS guarite possono riprovare.
 */
export async function extractDominantColorMainThread(
  src: string,
  useCrossOrigin = true,
  algorithm: DominantColorAlgorithm = 'balanced',
): Promise<DominantColor | null> {
  if (!src) return null;
  const cacheKey = makeDominantColorCacheKey(src, algorithm);
  const cached = dominantColorCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  const isLocal = src.startsWith('blob:') || src.startsWith('data:');
  const loadViaImg = (url: string, cors: boolean) =>
    new Promise<DominantColor | null>((resolve) => {
      const img = new Image();
      if (cors && !url.startsWith('blob:') && !url.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(drawImageToDominantColor(img, algorithm));
      img.onerror = () => resolve(null);
      img.src = url;
    });

  let result = await loadViaImg(src, useCrossOrigin && !isLocal);

  if (!result && useCrossOrigin && !isLocal && typeof fetch === 'function') {
    try {
      const resp = await fetch(src, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'reload',
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        try {
          result = await loadViaImg(objUrl, false);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      }
    } catch {
      // ignore
    }
  }

  if (result) {
    dominantColorCache.set(cacheKey, result);
  }
  return result;
}

export async function extractDominantColorInfo(
  src: string,
  useCrossOrigin = true,
  algorithm: DominantColorAlgorithm = 'balanced',
): Promise<DominantColor | null> {
  return extractDominantColorMainThread(src, useCrossOrigin, algorithm);
}

/**
 * Estrae il colore dominante (HSL) da un'immagine usando un canvas ridimensionato
 * con cache per URL/algoritmo e fallback sicuro in caso di CORS o errori di caricamento.
 */
export async function extractDominantColor(
  src: string,
  useCrossOrigin = true,
  algorithm: DominantColorAlgorithm = 'balanced',
): Promise<HslColor | null> {
  const info = await extractDominantColorMainThread(src, useCrossOrigin, algorithm);
  if (!info) return null;
  return { h: info.h, s: info.s, l: info.l };
}

/**
 * Costruisce una griglia cols × rows di colori hex a partire dalla mappa slotId -> hex.
 */
export function buildAmbientColorGrid(
  slotIds: string[],
  cols: number,
  rows: number,
  colorBySlotId: Record<string, string | null | undefined>,
  fallbackHex = '#101012',
): string[] {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const total = safeCols * safeRows;
  const grid = new Array<string>(total);
  for (let i = 0; i < total; i++) {
    const slotId = slotIds[i];
    const color = slotId ? colorBySlotId[slotId] : undefined;
    grid[i] = color && /^#[0-9a-f]{6}$/i.test(color) ? color : fallbackHex;
  }
  return grid;
}

/**
 * Fallback CSS puro (senza canvas) per lo sfondo ambient blur: combina i colori
 * dominanti nelle rispettive posizioni usando radial-gradient multipli.
 */
export function buildAmbientCssBackground(
  colors: string[],
  cols: number,
  rows: number,
  fallbackHex = '#101012',
): string {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const maxStops = 9;
  const step = Math.max(1, Math.ceil((safeCols * safeRows) / maxStops));
  const layers: string[] = [];
  const radiusX = Math.max(24, Math.round(115 / Math.sqrt(safeCols)));
  const radiusY = Math.max(24, Math.round(115 / Math.sqrt(safeRows)));

  for (let i = 0; i < colors.length; i += step) {
    const color = colors[i];
    if (!color || color.toLowerCase() === fallbackHex.toLowerCase()) continue;
    const col = i % safeCols;
    const row = Math.floor(i / safeCols);
    const xPct = safeCols === 1 ? 50 : Math.round(((col + 0.5) / safeCols) * 100);
    const yPct = safeRows === 1 ? 50 : Math.round(((row + 0.5) / safeRows) * 100);
    layers.push(
      `radial-gradient(${radiusX}% ${radiusY}% at ${xPct}% ${yPct}%, ${color} 0%, transparent 100%)`,
    );
  }

  return layers.length > 0 ? `${layers.join(', ')}, ${fallbackHex}` : fallbackHex;
}

/**
 * Regola saturazione e luminosità di un colore hex per lo sfondo ambient blur.
 */
export function tuneAmbientHex(hex: string, saturationPct = 120, brightnessPct = 55): string {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const satScale = Math.max(0, Math.min(2, saturationPct / 100));
  const briScale = Math.max(0.15, Math.min(1.5, brightnessPct / 100));

  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const nr = (luma + (r - luma) * satScale) * briScale;
  const ng = (luma + (g - luma) * satScale) * briScale;
  const nb = (luma + (b - luma) * satScale) * briScale;
  return rgbToHex(nr, ng, nb);
}
