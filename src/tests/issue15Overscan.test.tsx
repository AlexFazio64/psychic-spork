import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CollageRenderer } from '../components/CollageRenderer.tsx';
import { computeGridMetrics } from '../domain/layout.ts';
import { createDefaultProject, createDefaultSettings, createEmptySlot } from '../domain/types.ts';
import {
  computeExportStageGeometry,
  hasPotentialOverflowTransform,
} from '../export/overscan.ts';

describe('overscan / 3D transform export (#15)', () => {
  it('detects 3D/2D transforms in global CSS, slot CSS, and slot rotations', () => {
    const empty = createEmptySlot('Plain', 'confirmed');
    expect(hasPotentialOverflowTransform('', [empty])).toBe(false);
    expect(
      hasPotentialOverflowTransform(
        '.collage-root { transform: rotate3d(0.7, 0, 0.5, -70deg); }',
        [empty],
      ),
    ).toBe(true);

    const rotated = { ...createEmptySlot('Rotated', 'confirmed'), styleOverride: { rotation: 8 } };
    expect(hasPotentialOverflowTransform('', [rotated])).toBe(true);

    const slotCss = { ...createEmptySlot('Skewed', 'confirmed'), customCss: 'transform: skewY(5deg);' };
    expect(hasPotentialOverflowTransform('', [slotCss])).toBe(true);
  });

  it('computes identity geometry when disabled, uniform bleed when enabled, and expanded bounds for auto-fit', () => {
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

    expect(
      computeExportStageGeometry({
        canvasWidth: 1000,
        canvasHeight: 500,
        enabled: true,
        bleedPx: 40,
        measuredBounds: { minX: -150, minY: -80, maxX: 1200, maxY: 540 },
      }),
    ).toEqual({ stageWidth: 1430, stageHeight: 700, offsetX: 190, offsetY: 120 });
  });

  it('sets overflow: visible on CollageRenderer when allowOverflow is true', () => {
    const project = createDefaultProject('Overflow Test');
    project.items = [createEmptySlot('A', 'confirmed')];
    const metrics = computeGridMetrics(project.grid, project.globalStyle, 1, project.items);

    const { container: clipped } = render(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={createDefaultSettings()}
        localAssetUrls={{}}
        scopeId="clipped"
      />,
    );
    expect((clipped.querySelector('.collage-root') as HTMLElement).style.overflow).toBe('');

    const { container: unclipped } = render(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={createDefaultSettings()}
        localAssetUrls={{}}
        scopeId="unclipped"
        allowOverflow
      />,
    );
    expect((unclipped.querySelector('.collage-root') as HTMLElement).style.overflow).toBe(
      'visible',
    );
  });
});
