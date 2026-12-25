import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { computeGridMetrics } from '../domain/layout.ts';
import {
  createDefaultProject,
  createEmptySlot,
  type SlotItem,
} from '../domain/types.ts';
import {
  renderCollageScene,
  type AnyCanvas2DContext,
} from '../rendering/canvasScene.ts';
import {
  canvasToScreenPoint,
  computeSlotGeometries,
  computeVisibleCanvasBounds,
  hitTestSlot,
  intersectsBounds,
  screenToCanvasPoint,
} from '../rendering/hitTest.ts';
import {
  PreviewImageCache,
  selectBaseTmdbSize,
  selectZoomTmdbSize,
} from '../rendering/imageBitmapCache.ts';

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    disconnect() {}
    unobserve() {}
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver);

  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
  }
});

function makeLarge99Project() {
  const project = createDefaultProject('2026');
  project.grid.layoutMode = 'auto';
  project.grid.sizingMode = 'fixed-slot';
  project.grid.slotWidth = 400;
  project.grid.slotHeight = 600;
  project.grid.slotAspectRatio = '2:3';
  project.grid.lastRowAlign = 'center';
  project.globalStyle.gapUnit = 'px';
  project.globalStyle.gapX = 10;
  project.globalStyle.gapY = 10;
  project.globalStyle.caption.placement = 'outside';
  project.items = Array.from({ length: 99 }, (_, i) => ({
    ...createEmptySlot(`Film ${i + 1}`, 'confirmed'),
    slotId: `slot_${i + 1}`,
  }));
  return project;
}

describe('hybridPreview (#43)', () => {
  it('projects screen <-> canvas coordinates accurately and culls offscreen slots', () => {
    const project = makeLarge99Project();
    const metrics = computeGridMetrics(
      project.grid,
      project.globalStyle,
      project.items.length,
      project.items,
    );
    const pan = { x: 120, y: -80 };
    const scale = 0.65;
    const stageW = 900;
    const stageH = 600;

    const screenPt = canvasToScreenPoint(
      metrics.canvasWidth / 2,
      metrics.canvasHeight / 2,
      stageW,
      stageH,
      metrics.canvasWidth,
      metrics.canvasHeight,
      pan,
      scale,
    );
    expect(screenPt.x).toBeCloseTo(stageW / 2 + pan.x, 3);
    expect(screenPt.y).toBeCloseTo(stageH / 2 + pan.y, 3);

    const back = screenToCanvasPoint(
      321,
      456,
      stageW,
      stageH,
      metrics.canvasWidth,
      metrics.canvasHeight,
      pan,
      scale,
    );
    const roundTrip = canvasToScreenPoint(
      back.x,
      back.y,
      stageW,
      stageH,
      metrics.canvasWidth,
      metrics.canvasHeight,
      pan,
      scale,
    );
    expect(roundTrip.x).toBeCloseTo(321, 3);
    expect(roundTrip.y).toBeCloseTo(456, 3);

    // Zoomed in on a large 99-slot grid: only a small subset intersects the viewport
    const geometries = computeSlotGeometries(project, metrics);
    const bounds = computeVisibleCanvasBounds(
      400,
      400,
      metrics.canvasWidth,
      metrics.canvasHeight,
      { x: 0, y: 0 },
      1,
      20,
    );
    const visible = geometries.filter((g) => intersectsBounds(g.aabb, bounds));
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length).toBeLessThan(15);
  });

  it('hit-tests standard slots, centered last row, and rotated slots accurately', () => {
    const project = createDefaultProject('HitTest');
    project.grid.layoutMode = 'manual';
    project.grid.columns = 3;
    project.grid.rows = 2;
    project.grid.lastRowAlign = 'center';
    project.items = [
      { ...createEmptySlot('A', 'confirmed'), slotId: 'a' },
      { ...createEmptySlot('B', 'confirmed'), slotId: 'b' },
      { ...createEmptySlot('C', 'confirmed'), slotId: 'c' },
      {
        ...createEmptySlot('D', 'confirmed'),
        slotId: 'd',
        styleOverride: { rotation: 30 },
      },
    ];
    const metrics = computeGridMetrics(project.grid, project.globalStyle, 4, project.items);
    const geometries = computeSlotGeometries(project, metrics);

    const geomA = geometries.find((g) => g.slotId === 'a')!;
    expect(hitTestSlot(geomA.cx, geomA.slotY + 10, geometries)).toBe('a');

    // Last row centered slot D should hit at its center even with 30deg rotation
    const geomD = geometries.find((g) => g.slotId === 'd')!;
    expect(hitTestSlot(geomD.cx, geomD.slotY + geomD.slotH / 2, geometries)).toBe('d');

    // Point far outside any slot returns null
    expect(hitTestSlot(-100, -100, geometries)).toBeNull();
  });

  it('selects simplified C+B2 TMDB LOD sizes, reuses >= cache, and evicts LRU calling .close()', async () => {
    expect(selectBaseTmdbSize(12, 'balanced', 'low')).toBe('w780');
    expect(selectBaseTmdbSize(25, 'balanced', 'high')).toBe('w780');
    expect(selectBaseTmdbSize(36, 'balanced', 'low')).toBe('w342');
    expect(selectBaseTmdbSize(99, 'balanced', 'low')).toBe('w185');
    expect(selectBaseTmdbSize(99, 'balanced', 'mid')).toBe('w342');
    expect(selectBaseTmdbSize(99, 'original', 'low')).toBe('w342');

    expect(selectZoomTmdbSize(400, 0.09, 2, 'balanced')).toBe('w185');
    expect(selectZoomTmdbSize(400, 0.18, 2, 'balanced')).toBe('w185');
    expect(selectZoomTmdbSize(400, 0.5, 2, 'balanced')).toBe('w780');
    expect(selectZoomTmdbSize(400, 1.0, 2, 'balanced')).toBe('w780');
    expect(selectZoomTmdbSize(400, 1.0, 2, 'original')).toBe('original');

    const closedUrls: string[] = [];
    const requestedUrls: string[] = [];
    const makeSlot = (id: string): SlotItem => ({
      ...createEmptySlot(id, 'confirmed'),
      slotId: id,
      image: {
        kind: 'tmdb',
        category: 'poster',
        filePath: `/${id}.jpg`,
        url: `https://image.tmdb.org/t/p/original/${id}.jpg`,
        previewUrl: `https://image.tmdb.org/t/p/w780/${id}.jpg`,
        width: 1000,
        height: 1500,
        aspectRatio: 2 / 3,
      },
    });

    // Budget fits exactly 2 entries of 100x100x4 = 40_000 bytes
    const cache = new PreviewImageCache({
      baseBudgetBytes: 80_000,
      hdBudgetBytes: 80_000,
      maxConcurrent: 2,
      loader: async (url) => {
        requestedUrls.push(url);
        return {
          source: {
            width: 100,
            height: 100,
            close: () => closedUrls.push(url),
          } as unknown as ImageBitmap,
          width: 100,
          height: 100,
        };
      },
    });

    let loaded = 0;
    const onLoaded = () => {
      loaded++;
    };
    const s1 = makeSlot('s1');
    const s2 = makeSlot('s2');
    const s3 = makeSlot('s3');

    cache.requestSlotImage(s1, {}, 'hd', 'w780', onLoaded);
    cache.requestSlotImage(s2, {}, 'hd', 'w780', onLoaded);
    await new Promise((r) => setTimeout(r, 20));
    expect(loaded).toBe(2);
    expect(cache.getStats().hdCount).toBe(2);

    // Requesting a smaller size (w342 / w185) when w780 is already cached must NOT re-download
    cache.requestSlotImage(s1, {}, 'base', 'w342', onLoaded);
    cache.requestSlotImage(s1, {}, 'base', 'w185', onLoaded);
    await new Promise((r) => setTimeout(r, 15));
    expect(requestedUrls).toHaveLength(2);

    // Touch s1 so s2 becomes LRU
    expect(cache.getBestDrawable(s1, {}, 'w342', 'w185')).not.toBeNull();

    // Load s3 -> should evict s2 and call close() on s2
    cache.requestSlotImage(s3, {}, 'hd', 'w780', onLoaded);
    await new Promise((r) => setTimeout(r, 20));
    expect(cache.getStats().hdCount).toBe(2);
    expect(closedUrls).toHaveLength(1);
    expect(closedUrls[0]).toContain('/s2.jpg');

    cache.dispose();
    expect(closedUrls).toHaveLength(3);
  });

  it('keeps zoom LOD strictly monotonic, prevents single-item self-eviction, and upgrades capped base bitmaps', async () => {
    const requested: Array<{ url: string; maxWidth?: number }> = [];
    const bitmapsByTag = new Map<string, ImageBitmap>();

    const slot: SlotItem = {
      ...createEmptySlot('mono', 'confirmed'),
      slotId: 'mono',
      image: {
        kind: 'tmdb',
        category: 'poster',
        filePath: '/mono.jpg',
        url: 'https://image.tmdb.org/t/p/original/mono.jpg',
        previewUrl: 'https://image.tmdb.org/t/p/w780/mono.jpg',
        width: 2000,
        height: 3000,
        aspectRatio: 2 / 3,
      },
    };

    const cache = new PreviewImageCache({
      baseBudgetBytes: 500_000,
      hdBudgetBytes: 50_000, // intentionally smaller than single HD bitmap to verify non-self-eviction
      baseMaxWidth: 320, // caps w780 base decode
      hdMaxWidth: 1440,
      maxConcurrent: 2,
      loader: async (url, options) => {
        const maxWidth = options.maxWidth;
        requested.push({ url, maxWidth });
        const tag = `${url}|${maxWidth ?? 'full'}`;
        const w = maxWidth ?? 780;
        const h = Math.round(w * 1.5);
        const bmp = { width: w, height: h, tag, close: vi.fn() } as unknown as ImageBitmap;
        bitmapsByTag.set(tag, bmp);
        return { source: bmp, width: w, height: h };
      },
    });

    // 1. Load base w780 capped at 320px
    cache.requestSlotImage(slot, {}, 'base', 'w780', () => {});
    await new Promise((r) => setTimeout(r, 20));
    expect(requested).toHaveLength(1);
    expect(requested[0]?.maxWidth).toBe(320);

    // 2. Requesting HD w780 MUST upgrade to uncapped 780px (capped base entry must not block HD)
    cache.requestSlotImage(slot, {}, 'hd', 'w780', () => {});
    await new Promise((r) => setTimeout(r, 20));
    expect(requested).toHaveLength(2);
    expect(requested[1]?.url).toContain('/w780/mono.jpg');
    expect(requested[1]?.maxWidth).toBe(1440);

    // 3. Even though 780x1170x4 (~3.65 MB) exceeds 50 KB hdBudgetBytes, single HD item must NOT self-evict
    expect(cache.getStats().hdCount).toBe(1);

    // 4. Monotonic fallback: when zooming to 'original' before 'original' is loaded,
    // getBestDrawable MUST return the 780px HD bitmap instead of dropping back to the 320px base bitmap!
    const drawableWhileLoadingOriginal = cache.getBestDrawable(slot, {}, 'original', 'w185') as unknown as {
      width: number;
    };
    expect(drawableWhileLoadingOriginal).not.toBeNull();
    expect(drawableWhileLoadingOriginal.width).toBe(1440);

    cache.dispose();
  });

  it('culls slots outside visibleBounds in shared renderCollageScene', () => {
    const project = makeLarge99Project();
    const metrics = computeGridMetrics(
      project.grid,
      project.globalStyle,
      project.items.length,
      project.items,
    );
    const geometries = computeSlotGeometries(project, metrics);
    const requestedSlotIds: string[] = [];

    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      setLineDash: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      measureText: (t: string) => ({ width: t.length * 8 }),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
    } as unknown as AnyCanvas2DContext;

    const first = geometries[0]!;
    renderCollageScene(mockCtx, project, metrics, {
      getSlotImage: (slotId) => {
        requestedSlotIds.push(slotId);
        return null;
      },
      geometries,
      visibleBounds: {
        minX: first.slotX,
        minY: first.slotY,
        maxX: first.slotX + 50,
        maxY: first.slotY + 50,
      },
      interactive: true,
    });

    expect(requestedSlotIds.length).toBeGreaterThanOrEqual(1);
    expect(requestedSlotIds.length).toBeLessThan(10);
  });

  it('switches automatically between GPU Canvas 2D and DOM CSS live with GPU risk warning', () => {
    const { container } = render(<App />);

    // Add one slot so stage HUD and preview engine mount
    fireEvent.click(screen.getByRole('button', { name: /File locale/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chiudi/i }));

    // Default (no Custom CSS) -> GPU Canvas 2D preview
    const canvasRoot = container.querySelector('[data-render-engine="canvas2d"]');
    expect(canvasRoot).not.toBeNull();
    expect(container.querySelector('[data-engine-badge="gpu"]')?.textContent).toBe('GPU');

    // Add Custom CSS -> switches to DOM CSS live preview
    fireEvent.click(screen.getByRole('tab', { name: /CSS/i }));
    const cssInput = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(cssInput).not.toBeNull();
    fireEvent.change(cssInput, {
      target: { value: '.collage-slot { filter: grayscale(1); }' },
    });

    expect(container.querySelector('[data-render-engine="dom"]')).not.toBeNull();
    expect(container.querySelector('[data-engine-badge="dom"]')?.textContent).toBe('CSS live');

    // Clear Custom CSS -> switches back to GPU Canvas 2D preview
    fireEvent.change(cssInput, { target: { value: '' } });
    expect(container.querySelector('[data-render-engine="canvas2d"]')).not.toBeNull();
    expect(container.querySelector('[data-engine-badge="gpu"]')?.textContent).toBe('GPU');
  });
});
