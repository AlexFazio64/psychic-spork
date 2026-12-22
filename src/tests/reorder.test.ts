import { describe, expect, it } from 'vitest';
import { moveSlotToIndex } from '../domain/reorder.ts';

describe('reorder domain', () => {
  it('moves an item forward and backward accurately', () => {
    expect(moveSlotToIndex(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveSlotToIndex(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'd', 'a']);
    expect(moveSlotToIndex(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveSlotToIndex(['a', 'b', 'c', 'd'], 2, 1)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('clamps target index and handles invalid source indices without mutating', () => {
    const src = ['a', 'b', 'c'];
    expect(moveSlotToIndex(src, 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveSlotToIndex(src, 2, -5)).toEqual(['c', 'a', 'b']);
    expect(moveSlotToIndex(src, -1, 1)).toEqual(['a', 'b', 'c']);
    expect(moveSlotToIndex(src, 10, 0)).toEqual(['a', 'b', 'c']);
    expect(src).toEqual(['a', 'b', 'c']);
  });
});
