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
