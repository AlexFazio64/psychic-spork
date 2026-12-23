export interface HslColor {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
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

const dominantColorCache = new Map<string, HslColor | null>();

export function clearDominantColorCache(): void {
  dominantColorCache.clear();
}

/**
 * Estrae il colore dominante (HSL) da un'immagine usando un canvas ridimensionato
 * con cache per URL e fallback sicuro in caso di CORS o errori di caricamento.
 */
export async function extractDominantColor(src: string, useCrossOrigin = true): Promise<HslColor | null> {
  if (!src) return null;
  if (dominantColorCache.has(src)) {
    return dominantColorCache.get(src) ?? null;
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  const result = await new Promise<HslColor | null>((resolve) => {
    const img = new Image();
    if (useCrossOrigin && !src.startsWith('blob:') && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const w = 24;
        const h = 36;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3] ?? 0;
          if (a < 128) continue;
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

        if (weightSum <= 0) {
          resolve(null);
          return;
        }
        resolve(rgbToHsl(sumR / weightSum, sumG / weightSum, sumB / weightSum));
      } catch {
        // Canvas tainted (CORS bloccato)
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

  dominantColorCache.set(src, result);
  return result;
}
