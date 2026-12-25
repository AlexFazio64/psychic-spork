import { describe, expect, it } from 'vitest';
import {
  applyAffine,
  computeCanvasAffineMatrix,
  computeTransformedSize,
  invertAffine,
  tryParseLegacyTransformCss,
} from '../domain/transform.ts';
import { parseProjectJson } from '../domain/schema.ts';
import { createDefaultProject, createEmptySlot } from '../domain/types.ts';
import {
  computeExportStageGeometry,
  hasPotentialOverflowTransform,
} from '../export/overscan.ts';

describe('native 2D affine transforms & centered export bounds (#60, #61)', () => {
  it('detects native transforms, legacy CSS transforms, and slot rotations', () => {
    const empty = createEmptySlot('Plain', 'confirmed');
    expect(hasPotentialOverflowTransform('', [empty])).toBe(false);
    expect(
      hasPotentialOverflowTransform('', [empty], {
        preset: 'isometric',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        axisX: 0.6,
        axisY: 0.6,
        axisZ: 0.6,
        angle: -55,
      }),
    ).toBe(true);

    const rotated = { ...createEmptySlot('Rotated', 'confirmed'), styleOverride: { rotation: 8 } };
    expect(hasPotentialOverflowTransform('', [rotated])).toBe(true);
  });

  it('centers export geometry strictly on measured bounds or native transform without unioning unrotated canvas (#61)', () => {
    expect(
      computeExportStageGeometry({
        canvasWidth: 1000,
        canvasHeight: 500,
        enabled: false,
        bleedPx: 120,
      }),
    ).toEqual({ stageWidth: 1000, stageHeight: 500, offsetX: 0, offsetY: 0 });

    expect(
      computeExportStageGeometry({
        canvasWidth: 1000,
        canvasHeight: 500,
        enabled: true,
        bleedPx: 120,
      }),
    ).toEqual({ stageWidth: 1240, stageHeight: 740, offsetX: 120, offsetY: 120 });

    // Measured bounds smaller/shifted relative to original [0,0,1000,500]:
    // MUST fit strictly around measuredBounds [100..900, 50..450] + bleed 40
    expect(
      computeExportStageGeometry({
        canvasWidth: 1000,
        canvasHeight: 500,
        enabled: true,
        bleedPx: 40,
        measuredBounds: { minX: 100, minY: 50, maxX: 900, maxY: 450 },
      }),
    ).toEqual({ stageWidth: 880, stageHeight: 480, offsetX: -60, offsetY: -10 });

    // Native orthographic rotate3d(0.6, 0.6, 0.6, -55deg) on 3920x6880:
    // MUST be strictly centered around transformed corners with zero unrotated-box waste
    const iso = tryParseLegacyTransformCss('.collage-root {\n  Transform: rotate3d(0.6, 0.6, 0.6, -55deg);\n}');
    expect(iso).not.toBeNull();
    expect(iso?.preset).toBe('isometric');

    const m = computeCanvasAffineMatrix(iso);
    const sz = computeTransformedSize(3920, 6880, m);
    const geom = computeExportStageGeometry({
      canvasWidth: 3920,
      canvasHeight: 6880,
      enabled: true,
      bleedPx: 120,
      transform: iso,
    });
    expect(geom.stageWidth).toBe(Math.ceil(sz.width + 240));
    expect(geom.stageHeight).toBe(Math.ceil(sz.height + 240));
    // Matches exact rotate3d width (7278px) while eliminating 659px of dead vertical union space (6461 vs 7120)
    expect(geom.stageWidth).toBe(7278);
    expect(geom.stageHeight).toBeLessThan(7120);

    // Affine apply + invert round-trip
    const p = applyAffine(m, 300, -450);
    const back = invertAffine(m, p.x, p.y);
    expect(back?.x).toBeCloseTo(300, 4);
    expect(back?.y).toBeCloseTo(-450, 4);
  });

  it('auto-migrates legacy .collage-root rotate3d customCss into native globalStyle.transform on JSON import', () => {
    const project = createDefaultProject('Legacy 3D');
    project.globalStyle.customCss = '.collage-root {\n  Transform: rotate3d(0.6, 0.6, 0.6, -55deg);\n}';
    const parsed = parseProjectJson(project);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.globalStyle.transform?.preset).toBe('isometric');
      expect(parsed.project.globalStyle.transform?.angle).toBe(-55);
    }
  });
});
