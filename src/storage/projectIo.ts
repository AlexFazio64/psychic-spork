import { parseProjectJson, sanitizeProjectForExport } from '../domain/schema.ts';
import { createId, type Project } from '../domain/types.ts';
import { getLocalAsset, putLocalAsset } from './indexedDb.ts';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Errore lettura file.'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function estimateEmbeddedLocalAssetsBytes(project: Project): Promise<number> {
  let total = 0;
  const seen = new Set<string>();
  for (const item of project.items) {
    const id = item.image?.localAssetId;
    if (item.image?.kind === 'local' && id && !seen.has(id)) {
      seen.add(id);
      const asset = await getLocalAsset(id);
      if (asset) {
        // Base64 espande di ~33%
        total += Math.round(asset.sizeBytes * 1.34);
      }
    }
  }
  return total;
}

/**
 * Esporta il progetto in JSON versionato garantendo l'assenza assoluta della chiave API BYOK.
 */
export async function exportProjectToJson(
  project: Project,
  options: { embedLocalAssets: boolean },
): Promise<string> {
  const clean = sanitizeProjectForExport(project);

  if (options.embedLocalAssets) {
    const nextItems = await Promise.all(
      clean.items.map(async (item) => {
        if (item.image?.kind === 'local' && item.image.localAssetId) {
          const asset = await getLocalAsset(item.image.localAssetId);
          if (asset) {
            const dataUrl = await blobToDataUrl(asset.blob);
            return {
              ...item,
              image: {
                ...item.image,
                embeddedDataUrl: dataUrl,
                localFileName: asset.fileName,
              },
            };
          }
        }
        return item;
      }),
    );
    return JSON.stringify({ ...clean, items: nextItems }, null, 2);
  }

  // Modalità leggera: rimuove eventuali dataUrl incorporati
  const lightItems = clean.items.map((item) => {
    if (!item.image?.embeddedDataUrl) return item;
    const { embeddedDataUrl: _omit, ...rest } = item.image;
    return { ...item, image: rest };
  });

  return JSON.stringify({ ...clean, items: lightItems }, null, 2);
}

export async function importProjectFromJson(
  rawText: string,
  mode: 'replace' | 'new',
): Promise<{ ok: true; project: Project } | { ok: false; error: string }> {
  const parsed = parseProjectJson(rawText);
  if (!parsed.ok) return parsed;

  const baseProject = parsed.project;
  const restoredItems = await Promise.all(
    baseProject.items.map(async (item) => {
      if (item.image?.kind === 'local' && item.image.embeddedDataUrl) {
        try {
          const blob = await dataUrlToBlob(item.image.embeddedDataUrl);
          const assetId = item.image.localAssetId || createId('asset');
          await putLocalAsset({
            id: assetId,
            fileName: item.image.localFileName || 'immagine-importata',
            mimeType: blob.type || 'image/png',
            width: item.image.width,
            height: item.image.height,
            sizeBytes: blob.size,
            createdAt: Date.now(),
            blob,
          });
          const { embeddedDataUrl: _omit, ...restImage } = item.image;
          return {
            ...item,
            image: {
              ...restImage,
              localAssetId: assetId,
            },
          };
        } catch {
          return item;
        }
      }
      return item;
    }),
  );

  const project: Project = {
    ...baseProject,
    id: mode === 'new' ? createId('proj') : baseProject.id,
    name: mode === 'new' ? `${baseProject.name} (importato)` : baseProject.name,
    updatedAt: new Date().toISOString(),
    items: restoredItems,
  };

  return { ok: true, project };
}

export function triggerTextDownload(content: string, filename: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
