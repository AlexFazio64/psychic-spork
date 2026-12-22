import { describe, expect, it } from 'vitest';
import {
  computeAutoFitGrid,
  computeGridMetrics,
  parseAspectRatio,
} from '../domain/layout.ts';
import { createDefaultGlobalStyle, createDefaultGrid } from '../domain/types.ts';

describe('layout domain', () => {
  it('parses aspect ratio strings', () => {
    expect(parseAspectRatio('2:3')).toBeCloseTo(2 / 3, 3);
    expect(parseAspectRatio('16/9')).toBeCloseTo(16 / 9, 3);
    expect(parseAspectRatio('invalid', 1)).toBe(1);
  });

  it('computes sensible auto-fit rows and columns', () => {
    const landscape = computeAutoFitGrid(12, 16 / 9, 2 / 3);
    expect(landscape.cols * landscape.rows).toBeGreaterThanOrEqual(12);
    expect(landscape.cols).toBeGreaterThan(landscape.rows);
  });

  it('calculates fixed-slot total canvas dimensions accurately', () => {
    const grid = {
      ...createDefaultGrid(),
      sizingMode: 'fixed-slot' as const,
      columns: 3,
      rows: 2,
      slotWidth: 400,
      slotHeight: 600,
      slotAspectRatio: '2:3',
    };
    const style = {
      ...createDefaultGlobalStyle(),
      outerPadding: { top: 20, right: 20, bottom: 20, left: 20 },
      gapX: 10,
      gapY: 15,
    };

    const metrics = computeGridMetrics(grid, style, 5);
    expect(metrics.canvasWidth).toBe(40 + 3 * 400 + 2 * 10);
    expect(metrics.canvasHeight).toBe(40 + 2 * 600 + 15);
    expect(metrics.emptySlots).toBe(1);
    expect(metrics.overflowItems).toBe(0);
  });

  it('reports overflow items when grid has fewer cells than items', () => {
    const grid = {
      ...createDefaultGrid(),
      sizingMode: 'fixed-canvas' as const,
      columns: 2,
      rows: 2,
      canvasWidth: 1000,
      canvasHeight: 1000,
    };
    const metrics = computeGridMetrics(grid, createDefaultGlobalStyle(), 6);
    expect(metrics.overflowItems).toBe(2);
    expect(metrics.emptySlots).toBe(0);
  });
});
