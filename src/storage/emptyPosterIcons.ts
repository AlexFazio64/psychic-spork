import type { EmptyPosterVariant } from '../components/EmptyPosterIcon.tsx';

const STORAGE_KEY = 'postergrid:empty-icon-variants';
const CHANGE_EVENT = 'postergrid:empty-icon-change';

function readMap(): Record<string, EmptyPosterVariant> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, EmptyPosterVariant>;
  } catch {
    return {};
  }
}

export function getEmptyPosterVariant(slotId: string): EmptyPosterVariant {
  const val = readMap()[slotId];
  return val === 'clapperboard' ? 'clapperboard' : 'film';
}

export function setEmptyPosterVariant(slotId: string, variant: EmptyPosterVariant): void {
  if (typeof window === 'undefined') return;
  try {
    const next = { ...readMap(), [slotId]: variant };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { slotId, variant } }));
  } catch {
    // ignore storage quota errors
  }
}

export function onEmptyPosterVariantChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
