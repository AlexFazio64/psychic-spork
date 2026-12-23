/**
 * Sposta l'elemento in posizione fromIndex nella posizione toIndex (clamped),
 * restituendo un nuovo array senza mutare quello sorgente.
 */
export function moveSlotToIndex<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  const len = items.length;
  if (len <= 1 || fromIndex < 0 || fromIndex >= len) {
    return [...items];
  }
  const clampedTarget = Math.max(0, Math.min(len - 1, toIndex));
  if (clampedTarget === fromIndex) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(clampedTarget, 0, moved);
  return next;
}

/**
 * Mescola casualmente gli elementi usando l'algoritmo Fisher-Yates.
 * Restituisce un nuovo array senza mutare quello sorgente.
 */
export function shuffleSlots<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const next = [...items];
  if (next.length <= 1) return next;
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
  }
  return next;
}
