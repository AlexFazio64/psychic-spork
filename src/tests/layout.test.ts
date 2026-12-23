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
      outerPaddingUnit: 'px' as const,
      gapX: 10,
      gapY: 15,
      gapUnit: 'px' as const,
    };

    const metrics = computeGridMetrics(grid, style, 5);
    expect(metrics.canvasWidth).toBe(40 + 3 * 400 + 2 * 10);
    expect(metrics.canvasHeight).toBe(40 + 2 * 600 + 15);
    expect(metrics.outerPaddingPx).toEqual({ top: 20, right: 20, bottom: 20, left: 20 });
    expect(metrics.gapXPx).toBe(10);
    expect(metrics.gapYPx).toBe(15);
    expect(metrics.emptySlots).toBe(1);
    expect(metrics.overflowItems).toBe(0);
  });

  it('resolves percentage outerPadding and gap accurately in fixed-slot mode', () => {
    const grid = {
      ...createDefaultGrid(),
      sizingMode: 'fixed-slot' as const,
      columns: 2,
      rows: 2,
      slotWidth: 400,
      slotHeight: 600,
      slotAspectRatio: '2:3',
    };
    const style = {
      ...createDefaultGlobalStyle(),
      outerPadding: { top: 10, right: 10, bottom: 10, left: 10 },
      outerPaddingUnit: 'pct' as const,
      gapX: 5,
      gapY: 5,
      gapUnit: 'pct' as const,
    };

    const metrics = computeGridMetrics(grid, style, 4);
    expect(metrics.slotHeight).toBe(600);
    expect(metrics.outerPaddingPx.top).toBe(60);
    expect(metrics.gapXPx).toBe(30);
    expect(metrics.gapYPx).toBe(30);
    expect(metrics.canvasWidth).toBe(120 + 2 * 400 + 30);
    expect(metrics.canvasHeight).toBe(120 + 2 * 600 + 30);
  });

  it('resolves percentage spacing cleanly in fixed-canvas mode without NaN or overflow', () => {
    const grid = {
      ...createDefaultGrid(),
      sizingMode: 'fixed-canvas' as const,
      columns: 2,
      rows: 2,
      canvasWidth: 1600,
      canvasHeight: 1200,
    };
    const style = createDefaultGlobalStyle(); // pct defaults (6% pad, 3% gap)
    const metrics = computeGridMetrics(grid, style, 4);

    expect(Number.isFinite(metrics.slotWidth)).toBe(true);
    expect(Number.isFinite(metrics.slotHeight)).toBe(true);
    expect(metrics.outerPaddingPx.top).toBeGreaterThan(0);
    expect(metrics.gapYPx).toBeGreaterThan(0);
    expect(metrics.rowHeight).toBeGreaterThan(0);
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

  it('keeps poster slotWidth and slotHeight invariant when % caption size or inside/outside placement changes', () => {
    const grid = createDefaultGrid(); // auto-fit
    const baseStyle = createDefaultGlobalStyle();
    const baseMetrics = computeGridMetrics(grid, baseStyle, 4);

    const insideLargeStyle = {
      ...baseStyle,
      caption: {
        ...baseStyle.caption,
        enabled: true,
        placement: 'inside' as const,
        fontSize: 12,
        fontSizeUnit: 'pct' as const,
        paddingY: 4,
        paddingYUnit: 'pct' as const,
      },
    };
    const insideMetrics = computeGridMetrics(grid, insideLargeStyle, 4);
    expect(insideMetrics.slotWidth).toBe(baseMetrics.slotWidth);
    expect(insideMetrics.slotHeight).toBe(baseMetrics.slotHeight);
    expect(insideMetrics.rowHeight).toBe(baseMetrics.slotHeight);
    expect(insideMetrics.canvasHeight).toBe(baseMetrics.canvasHeight);

    const outsideSmallStyle = {
      ...baseStyle,
      caption: {
        ...baseStyle.caption,
        enabled: true,
        placement: 'outside' as const,
        edge: 'bottom' as const,
        fontSize: 2.5,
        fontSizeUnit: 'pct' as const,
      },
    };
    const outsideLargeStyle = {
      ...baseStyle,
      caption: {
        ...baseStyle.caption,
        enabled: true,
        placement: 'outside' as const,
        edge: 'bottom' as const,
        fontSize: 8,
        fontSizeUnit: 'pct' as const,
      },
    };
    const outSmall = computeGridMetrics(grid, outsideSmallStyle, 4);
    const outLarge = computeGridMetrics(grid, outsideLargeStyle, 4);

    expect(outSmall.slotWidth).toBe(baseMetrics.slotWidth);
    expect(outSmall.slotHeight).toBe(baseMetrics.slotHeight);
    expect(outLarge.slotWidth).toBe(baseMetrics.slotWidth);
    expect(outLarge.slotHeight).toBe(baseMetrics.slotHeight);
    expect(outLarge.extraBottom).toBeGreaterThan(outSmall.extraBottom);
    expect(outLarge.rowHeight).toBe(outLarge.slotHeight + outLarge.extraBottom);
    expect(outLarge.canvasHeight).toBeGreaterThan(outSmall.canvasHeight);
  });
});
