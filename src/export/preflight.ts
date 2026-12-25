import { ensureCorsImageUrl } from '../api/tmdb.ts';
import type { AppSettings, CorsStatus, Project, SlotItem } from '../domain/types.ts';
import {
  getCachedImageBlob,
  getLocalAsset,
  setCachedImageBlob,
} from '../storage/indexedDb.ts';

export interface PreflightIssue {
  slotId: string;
  label: string;
  reason: 'cors_blocked' | 'missing_local_asset' | 'fetch_failed';
  url?: string;
  message: string;
}

export interface PreflightResult {
  hydratedUrls: Record<string, string>; // slotId -> data: URL
  issues: PreflightIssue[];
  outputWidth: number;
  outputHeight: number;
  megapixels: number;
  sizeWarning: string | null;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Conversione Data URL fallita.'));
    reader.readAsDataURL(blob);
  });
}

function getSlotLabel(item: SlotItem): string {
  return item.tmdb?.title || item.rawQuery || item.image?.localFileName || item.slotId;
}

async function fetchCorsWithReloadRetry(rawUrl: string): Promise<Response> {
  const targetUrl = ensureCorsImageUrl(rawUrl);
  try {
    return await fetch(targetUrl, { mode: 'cors', credentials: 'omit' });
  } catch {
    return fetch(targetUrl, { mode: 'cors', credentials: 'omit', cache: 'reload' });
  }
}

export async function probeRemoteImageCors(
  url: string,
): Promise<{ status: CorsStatus; width: number; height: number; error?: string }> {
  try {
    const response = await fetchCorsWithReloadRetry(url);
    if (!response.ok) {
      return {
        status: 'error',
        width: 0,
        height: 0,
        error: `HTTP ${response.status}`,
      };
    }
    const blob = await response.blob();
    const dims = await measureImageBlob(blob);
    return { status: 'ok', width: dims.width, height: dims.height };
  } catch {
    return {
      status: 'blocked',
      width: 0,
      height: 0,
      error: 'Il server remoto non consente accesso CORS per l\'export PNG.',
    };
  }
}

export function measureImageBlob(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0 });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0 });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

export function evaluateOutputSizeWarning(width: number, height: number): string | null {
  const maxSide = Math.max(width, height);
  const megapixels = (width * height) / 1_000_000;
  if (maxSide > 8192) {
    return `Attenzione: un lato misura ${maxSide}px (> 8192px). Alcuni browser potrebbero bloccare o svuotare il PNG.`;
  }
  if (megapixels > 64) {
    return `Attenzione: area totale di ${megapixels.toFixed(1)} MP (> 64 MP). L'esportazione potrebbe richiedere molta memoria.`;
  }
  return null;
}

export async function runExportPreflight(
  project: Project,
  settings: AppSettings,
  canvasWidth: number,
  canvasHeight: number,
  scale: number,
  excludedSlotIds: Set<string> = new Set(),
): Promise<PreflightResult> {
  const outputWidth = Math.round(canvasWidth * scale);
  const outputHeight = Math.round(canvasHeight * scale);
  const megapixels = (outputWidth * outputHeight) / 1_000_000;
  const sizeWarning = evaluateOutputSizeWarning(outputWidth, outputHeight);

  const hydratedUrls: Record<string, string> = {};
  const issues: PreflightIssue[] = [];

  for (const item of project.items) {
    if (excludedSlotIds.has(item.slotId)) continue;
    if (!item.image) continue;

    const label = getSlotLabel(item);

    if (item.image.kind === 'local') {
      if (item.image.localAssetId) {
        const asset = await getLocalAsset(item.image.localAssetId);
        if (asset) {
          hydratedUrls[item.slotId] = await blobToDataUrl(asset.blob);
          continue;
        }
      }
      if (item.image.embeddedDataUrl) {
        hydratedUrls[item.slotId] = item.image.embeddedDataUrl;
        continue;
      }
      issues.push({
        slotId: item.slotId,
        label,
        reason: 'missing_local_asset',
        message: 'Immagine locale non trovata in IndexedDB.',
      });
      continue;
    }

    const rawSourceUrl = item.image.url;
    if (!rawSourceUrl) continue;
    const sourceUrl = ensureCorsImageUrl(rawSourceUrl);

    // Controlla cache IndexedDB (compatibile con URL legacy e URL ?cors=1)
    const cached =
      item.image.kind === 'tmdb'
        ? (await getCachedImageBlob(sourceUrl)) ?? (await getCachedImageBlob(rawSourceUrl))
        : null;
    if (cached) {
      hydratedUrls[item.slotId] = await blobToDataUrl(cached);
      continue;
    }

    try {
      const response = await fetchCorsWithReloadRetry(sourceUrl);
      if (!response.ok) {
        issues.push({
          slotId: item.slotId,
          label,
          reason: 'fetch_failed',
          url: sourceUrl,
          message: `Download fallito (HTTP ${response.status}).`,
        });
        continue;
      }
      const blob = await response.blob();
      if (item.image.kind === 'tmdb') {
        await setCachedImageBlob(sourceUrl, blob, settings.cacheTtlDays);
      }
      hydratedUrls[item.slotId] = await blobToDataUrl(blob);
    } catch {
      issues.push({
        slotId: item.slotId,
        label,
        reason: 'cors_blocked',
        url: sourceUrl,
        message:
          'Bloccato da CORS: il server remoto non consente la lettura dei pixel nel browser. Carica l\'immagine da disco oppure escludi lo slot.',
      });
    }
  }

  return {
    hydratedUrls,
    issues,
    outputWidth,
    outputHeight,
    megapixels,
    sizeWarning,
  };
}
