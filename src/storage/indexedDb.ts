import type { StorageStats } from '../domain/types.ts';
import { estimateLocalStorageBytes } from './localStore.ts';

const DB_NAME = 'psychic_spork_db';
const DB_VERSION = 1;

export const STORE_LOCAL_ASSETS = 'localAssets';
export const STORE_API_CACHE = 'apiCache';
export const STORE_IMAGE_CACHE = 'imageCache';

const MAX_TMDB_CACHE_MS = 180 * 24 * 60 * 60 * 1000; // 180 giorni max per termini TMDB

export interface LocalAssetRecord {
  id: string;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: number;
  blob: Blob;
}

export interface ApiCacheRecord<T = unknown> {
  key: string;
  data: T;
  sizeBytes: number;
  fetchedAt: number;
  expiresAt: number;
}

export interface ImageCacheRecord {
  url: string;
  mimeType: string;
  sizeBytes: number;
  fetchedAt: number;
  expiresAt: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB non disponibile in questo browser.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LOCAL_ASSETS)) {
        db.createObjectStore(STORE_LOCAL_ASSETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_API_CACHE)) {
        db.createObjectStore(STORE_API_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_IMAGE_CACHE)) {
        db.createObjectStore(STORE_IMAGE_CACHE, { keyPath: 'url' });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Impossibile aprire IndexedDB.'));
    };
  });

  return dbPromise;
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Operazione IndexedDB fallita.'));
  });
}

function wrapTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transazione IndexedDB fallita.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transazione IndexedDB annullata.'));
  });
}

function clampTtlMs(ttlDays: number): number {
  const days = Math.min(180, Math.max(1, Number.isFinite(ttlDays) ? ttlDays : 7));
  return Math.min(days * 24 * 60 * 60 * 1000, MAX_TMDB_CACHE_MS);
}

// --- Local Assets (user uploads) ---

export async function putLocalAsset(record: LocalAssetRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_LOCAL_ASSETS, 'readwrite');
  tx.objectStore(STORE_LOCAL_ASSETS).put(record);
  await wrapTx(tx);
}

export async function getLocalAsset(id: string): Promise<LocalAssetRecord | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDb();
  const tx = db.transaction(STORE_LOCAL_ASSETS, 'readonly');
  const res = await wrapRequest<LocalAssetRecord | undefined>(
    tx.objectStore(STORE_LOCAL_ASSETS).get(id),
  );
  return res ?? null;
}

export async function deleteLocalAsset(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(STORE_LOCAL_ASSETS, 'readwrite');
  tx.objectStore(STORE_LOCAL_ASSETS).delete(id);
  await wrapTx(tx);
}

export async function pruneUnusedLocalAssets(referencedIds: Set<string>): Promise<number> {
  if (!isIndexedDbAvailable()) return 0;
  const db = await openDb();
  const tx = db.transaction(STORE_LOCAL_ASSETS, 'readwrite');
  const store = tx.objectStore(STORE_LOCAL_ASSETS);
  const keys = await wrapRequest<IDBValidKey[]>(store.getAllKeys());
  let removed = 0;

  for (const key of keys) {
    const id = String(key);
    if (!referencedIds.has(id)) {
      store.delete(key);
      removed++;
    }
  }

  await wrapTx(tx);
  return removed;
}

// --- API Cache ---

export async function getApiCache<T>(key: string): Promise<T | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_API_CACHE, 'readonly');
    const record = await wrapRequest<ApiCacheRecord<T> | undefined>(
      tx.objectStore(STORE_API_CACHE).get(key),
    );
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      const delTx = db.transaction(STORE_API_CACHE, 'readwrite');
      delTx.objectStore(STORE_API_CACHE).delete(key);
      return null;
    }
    return record.data;
  } catch {
    return null;
  }
}

export async function setApiCache<T>(key: string, data: T, ttlDays: number): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const serialized = JSON.stringify(data);
    const now = Date.now();
    const record: ApiCacheRecord<T> = {
      key,
      data,
      sizeBytes: serialized.length * 2,
      fetchedAt: now,
      expiresAt: now + clampTtlMs(ttlDays),
    };
    const db = await openDb();
    const tx = db.transaction(STORE_API_CACHE, 'readwrite');
    tx.objectStore(STORE_API_CACHE).put(record);
    await wrapTx(tx);
  } catch {
    // Cache best-effort: non blocca la ricerca
  }
}

// --- Image Cache ---

export async function getCachedImageBlob(url: string): Promise<Blob | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_IMAGE_CACHE, 'readonly');
    const record = await wrapRequest<ImageCacheRecord | undefined>(
      tx.objectStore(STORE_IMAGE_CACHE).get(url),
    );
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      const delTx = db.transaction(STORE_IMAGE_CACHE, 'readwrite');
      delTx.objectStore(STORE_IMAGE_CACHE).delete(url);
      return null;
    }
    return record.blob;
  } catch {
    return null;
  }
}

export async function setCachedImageBlob(
  url: string,
  blob: Blob,
  ttlDays: number,
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const now = Date.now();
    const record: ImageCacheRecord = {
      url,
      mimeType: blob.type || 'image/jpeg',
      sizeBytes: blob.size,
      fetchedAt: now,
      expiresAt: now + clampTtlMs(ttlDays),
      blob,
    };
    const db = await openDb();
    const tx = db.transaction(STORE_IMAGE_CACHE, 'readwrite');
    tx.objectStore(STORE_IMAGE_CACHE).put(record);
    await wrapTx(tx);
  } catch {
    // Cache best-effort
  }
}

// --- Stats & Manual Cleanup ---

async function measureStore(
  db: IDBDatabase,
  storeName: string,
): Promise<{ count: number; bytes: number }> {
  const tx = db.transaction(storeName, 'readonly');
  const rows = await wrapRequest<Array<{ sizeBytes?: number }>>(
    tx.objectStore(storeName).getAll(),
  );
  let bytes = 0;
  for (const row of rows) {
    bytes += row.sizeBytes ?? 0;
  }
  return { count: rows.length, bytes };
}

export async function getStorageStats(): Promise<StorageStats> {
  const localStorageBytes = estimateLocalStorageBytes();
  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      browserUsageBytes = estimate.usage ?? null;
      browserQuotaBytes = estimate.quota ?? null;
    } catch {
      // ignore
    }
  }

  if (!isIndexedDbAvailable()) {
    return {
      localStorageBytes,
      apiCacheCount: 0,
      apiCacheBytes: 0,
      imageCacheCount: 0,
      imageCacheBytes: 0,
      localAssetsCount: 0,
      localAssetsBytes: 0,
      browserUsageBytes,
      browserQuotaBytes,
    };
  }

  const db = await openDb();
  const [apiStats, imgStats, assetStats] = await Promise.all([
    measureStore(db, STORE_API_CACHE),
    measureStore(db, STORE_IMAGE_CACHE),
    measureStore(db, STORE_LOCAL_ASSETS),
  ]);

  return {
    localStorageBytes,
    apiCacheCount: apiStats.count,
    apiCacheBytes: apiStats.bytes,
    imageCacheCount: imgStats.count,
    imageCacheBytes: imgStats.bytes,
    localAssetsCount: assetStats.count,
    localAssetsBytes: assetStats.bytes,
    browserUsageBytes,
    browserQuotaBytes,
  };
}

/**
 * Svuota esclusivamente cache API e anteprime/immagini scaricate.
 * Non tocca progetti, upload locali né chiave API BYOK.
 */
export async function clearApiAndImageCache(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction([STORE_API_CACHE, STORE_IMAGE_CACHE], 'readwrite');
  tx.objectStore(STORE_API_CACHE).clear();
  tx.objectStore(STORE_IMAGE_CACHE).clear();
  await wrapTx(tx);
}

/**
 * Cancella completamente tutti gli object store di IndexedDB.
 * Usare solo nel reset completo con conferma dell'utente.
 */
export async function clearAllIndexedDb(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(
    [STORE_LOCAL_ASSETS, STORE_API_CACHE, STORE_IMAGE_CACHE],
    'readwrite',
  );
  tx.objectStore(STORE_LOCAL_ASSETS).clear();
  tx.objectStore(STORE_API_CACHE).clear();
  tx.objectStore(STORE_IMAGE_CACHE).clear();
  await wrapTx(tx);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
