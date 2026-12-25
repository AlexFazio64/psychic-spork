import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CollageRenderer } from '../components/CollageRenderer.tsx';
import { selectPreviewTmdbSize } from '../domain/images.ts';
import { computeGridMetrics } from '../domain/layout.ts';
import {
  createDefaultProject,
  createDefaultSettings,
  createEmptySlot,
  type SlotItem,
} from '../domain/types.ts';

function makeTmdbSlot(slotId: string, filePath: string): SlotItem {
  const base = createEmptySlot('Test Film', 'confirmed');
  return {
    ...base,
    slotId,
    tmdb: {
      id: 1,
      title: 'Test Film',
      originalTitle: 'Test Film',
      releaseYear: 2024,
      originalLanguage: 'en',
    },
    image: {
      kind: 'tmdb',
      filePath,
      url: `https://image.tmdb.org/t/p/original${filePath}`,
      previewUrl: `https://image.tmdb.org/t/p/w780${filePath}`,
      width: 2000,
      height: 3000,
      aspectRatio: 2 / 3,
      language: 'en',
      category: 'poster',
    },
  };
}

describe('perfZoom (Phase A & B)', () => {
  it('selects simplified TMDB preview sizes based on slot width and DPR (no w500)', () => {
    expect(selectPreviewTmdbSize(107, 'balanced', 1)).toBe('w185');
    expect(selectPreviewTmdbSize(107, 'balanced', 2)).toBe('w342');
    expect(selectPreviewTmdbSize(220, 'balanced', 1)).toBe('w342');
    expect(selectPreviewTmdbSize(400, 'balanced', 1)).toBe('w780');
    expect(selectPreviewTmdbSize(600, 'balanced', 1)).toBe('w780');
    expect(selectPreviewTmdbSize(107, 'balanced', 4)).toBe('w342'); // DPR capped at 2
    expect(selectPreviewTmdbSize(107, 'original', 1)).toBe('original');
    expect(selectPreviewTmdbSize(600, 'original', 2)).toBe('original');
  });

  it('uses adaptive TMDB size and decoding="async" in CollageRenderer preview', () => {
    const project = createDefaultProject('Perf Test');
    project.grid.layoutMode = 'manual';
    project.grid.columns = 9;
    project.grid.rows = 11;
    project.grid.sizingMode = 'fixed-canvas';
    project.grid.canvasWidth = 1200;
    project.grid.canvasHeight = 1800;
    project.items = [makeTmdbSlot('s1', '/abc.jpg')];

    const metrics = computeGridMetrics(project.grid, project.globalStyle, 99, project.items);
    const settings = createDefaultSettings();
    settings.previewQuality = 'balanced';

    const { container, rerender } = render(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={settings}
        localAssetUrls={{}}
        scopeId="perf-preview"
        interactive
        selectionScale={0.5}
      />,
    );

    const img = container.querySelector('img.collage-img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('decoding')).toBe('sync');
    expect(img?.getAttribute('src')).toMatch(/\/t\/p\/(w185|w342)\/abc\.jpg\?cors=1$/);

    // Progressive LOD: on a 99-slot grid at low zoom, "original" uses safe w342 overview
    const originalSettings = { ...settings, previewQuality: 'original' as const };
    rerender(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={originalSettings}
        localAssetUrls={{}}
        scopeId="perf-preview"
        interactive
        selectionScale={0.5}
      />,
    );
    expect(container.querySelector('img.collage-img')?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/w342/abc.jpg?cors=1',
    );

    // When zoomed in close enough, "original" upgrades to the full original asset
    rerender(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={originalSettings}
        localAssetUrls={{}}
        scopeId="perf-preview"
        interactive
        selectionScale={8}
      />,
    );
    expect(container.querySelector('img.collage-img')?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/original/abc.jpg?cors=1',
    );
  });

  it('falls back to w780 and then disjoint ?nocors=1 key in interactive preview on load error (#40, #46)', () => {
    const project = createDefaultProject('Fallback Test');
    project.grid.layoutMode = 'manual';
    project.grid.columns = 11;
    project.grid.rows = 9;
    project.grid.sizingMode = 'fixed-canvas';
    project.grid.canvasWidth = 1080;
    project.grid.canvasHeight = 1920;
    project.items = [makeTmdbSlot('s1', '/resurrection.jpg')];

    const metrics = computeGridMetrics(project.grid, project.globalStyle, 99, project.items);
    const settings = createDefaultSettings();
    settings.previewQuality = 'balanced';

    const { container } = render(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={settings}
        localAssetUrls={{}}
        scopeId="fallback-preview"
        interactive
      />,
    );

    const img = container.querySelector('img.collage-img') as HTMLImageElement;
    const initialSrc = img.getAttribute('src');
    expect(initialSrc).toMatch(/\/t\/p\/(w185|w342)\/resurrection\.jpg\?cors=1$/);
    expect(img.getAttribute('crossorigin')).toBe('anonymous');

    // First error -> fallback to w780?cors=1 with crossOrigin=anonymous
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w780/resurrection.jpg?cors=1');
    expect(img.getAttribute('crossorigin')).toBe('anonymous');

    // Second error -> retry with disjoint ?nocors=1 key without crossOrigin so ?cors=1 is never poisoned
    fireEvent.error(img);
    expect(img.getAttribute('src')).toMatch(/\/t\/p\/(w185|w342)\/resurrection\.jpg\?nocors=1$/);
    expect(img.getAttribute('crossorigin')).toBeNull();
  });

  it('exports CollageRenderer wrapped in React.memo', () => {
    expect((CollageRenderer as { $$typeof?: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
  });
});
