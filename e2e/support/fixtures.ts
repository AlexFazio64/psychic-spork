import type { BrowserContext, Page } from '@playwright/test';
import { createDefaultProject, createEmptySlot, type Project } from '../../src/domain/types.ts';
import { makePosterPng } from './png.ts';

export const PROJECT_ID = 'proj_e2e';
const SIZE_PX: Record<string, [number, number]> = {
  w185: [185, 278],
  w342: [342, 513],
  w500: [500, 750],
  w780: [780, 1170],
  original: [1200, 1800],
};

export function buildTmdbProject(count: number, grid: Partial<Project['grid']> = {}): Project {
  const project = createDefaultProject('E2E');
  project.grid = { ...project.grid, ...grid };
  project.id = PROJECT_ID;
  project.items = Array.from({ length: count }, (_, i) => {
    const slot = createEmptySlot(`Film ${i + 1}`, 'confirmed');
    slot.slotId = `slot_e2e_${i}`;
    slot.tmdb = {
      id: 1000 + i,
      title: `Film ${i + 1}`,
      originalTitle: `Film ${i + 1}`,
      releaseYear: 2000 + i,
      originalLanguage: 'en',
      posterPath: `/e2e${i}.jpg`,
    };
    slot.image = {
      kind: 'tmdb',
      category: 'poster',
      filePath: `/e2e${i}.jpg`,
      url: `https://image.tmdb.org/t/p/original/e2e${i}.jpg?cors=1`,
      previewUrl: `https://image.tmdb.org/t/p/w342/e2e${i}.jpg?cors=1`,
      width: 2000,
      height: 3000,
      aspectRatio: 2 / 3,
      corsStatus: 'ok',
    };
    return slot;
  });
  return project;
}

/** Seeds localStorage (before app boot) with a project and sets it active. */
export async function seedProject(context: BrowserContext, project: Project): Promise<void> {
  await context.addInitScript(
    ({ project: p }) => {
      if (localStorage.getItem('ps_e2e_seeded')) return;
      localStorage.setItem('ps_e2e_seeded', '1');
      localStorage.setItem(`ps_project_${p.id}_v1`, JSON.stringify(p));
      localStorage.setItem(
        'ps_projects_index_v1',
        JSON.stringify({
          activeProjectId: p.id,
          projects: [{ id: p.id, name: p.name, updatedAt: p.updatedAt, itemCount: p.items.length }],
        }),
      );
      localStorage.setItem('ps_onboarding_done_v1', '1');
    },
    { project },
  );
}

export interface TmdbImageLog {
  /** requests per `size/path` key (query stripped) */
  counts: Map<string, number>;
  total: () => number;
}

/** Serves synthetic posters for image.tmdb.org (incl. worker requests) and counts requests. */
export async function mockTmdbImages(
  context: BrowserContext,
  opts: { flat?: boolean } = {},
): Promise<TmdbImageLog> {
  const counts = new Map<string, number>();
  await context.route('https://image.tmdb.org/**', async (route) => {
    const url = new URL(route.request().url());
    const m = url.pathname.match(/\/t\/p\/([^/]+)\/(.+)$/);
    const size = m?.[1] ?? 'w342';
    const path = m?.[2] ?? 'x.jpg';
    const key = `${size}/${path}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const [w, h] = SIZE_PX[size] ?? SIZE_PX.w342;
    const seed = Number(path.replace(/\D/g, '')) || 0;
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
      body: makePosterPng(w, h, seed, opts.flat),
    });
  });
  return { counts, total: () => [...counts.values()].reduce((a, b) => a + b, 0) };
}

export function canvasLocator(page: Page) {
  return page.locator('canvas.collage-canvas-el');
}

/** Grabs the canvas pixels as {w,h,data(luma array)} downsampled to a coarse grid. */
export async function sampleCanvas(page: Page, grid = 32): Promise<number[]> {
  return page.evaluate((g) => {
    const c = document.querySelector('canvas.collage-canvas-el') as HTMLCanvasElement;
    const off = document.createElement('canvas');
    off.width = g;
    off.height = g;
    const ctx = off.getContext('2d')!;
    ctx.drawImage(c, 0, 0, g, g);
    const d = ctx.getImageData(0, 0, g, g).data;
    const out: number[] = [];
    for (let i = 0; i < d.length; i += 4) out.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    return out;
  }, grid);
}

export function meanAbsDiff(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

export const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** 2x2 manual grid with filled slots: the viewport centre sits on the 4-slot intersection at any zoom. */
export const quadGrid: Partial<Project['grid']> = {
  layoutMode: 'manual',
  columns: 2,
  rows: 2,
  canvasWidth: 1600,
  canvasHeight: 1600,
  slotFit: 'fill',
};

export type Frac = { x: number; y: number; w: number; h: number };
/** Quadrant sample regions as fractions of the stage canvas (selected = top-left, other = bottom-right). */
export const SELECTED_REGION: Frac = { x: 0.2, y: 0.2, w: 0.2, h: 0.2 };
export const OTHER_REGION: Frac = { x: 0.6, y: 0.6, w: 0.2, h: 0.2 };

export function stageCenter(page: Page) {
  return canvasLocator(page)
    .boundingBox()
    .then((b) => {
      if (!b) throw new Error('canvas not visible');
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b };
    });
}

/** Mean luma and edge energy (mean |dx| luma, normalised) of a canvas region given as fractions. */
export async function regionStats(page: Page, f: Frac): Promise<{ luma: number; edge: number }> {
  return page.evaluate((fr) => {
    const c = document.querySelector('canvas.collage-canvas-el') as HTMLCanvasElement;
    const sx = Math.round(c.width * fr.x);
    const sy = Math.round(c.height * fr.y);
    const sw = Math.max(1, Math.round(c.width * fr.w));
    const sh = Math.max(1, Math.round(c.height * fr.h));
    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const ctx = off.getContext('2d')!;
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = ctx.getImageData(0, 0, sw, sh).data;
    let sum = 0;
    let edge = 0;
    let n = 0;
    for (let y = 0; y < sh; y++) {
      let prev = -1;
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        sum += l;
        if (prev >= 0) edge += Math.abs(l - prev);
        prev = l;
        n++;
      }
    }
    return { luma: sum / n, edge: edge / n };
  }, f);
}

export function zoomLabel(page: Page) {
  return page.locator('.hud-zoom-label');
}

export async function zoomLabelValue(page: Page): Promise<number> {
  const t = (await zoomLabel(page).textContent()) ?? '0';
  return parseInt(t.replace(/\D/g, ''), 10);
}

/** Wheel-zoom around the stage centre (keeps pan at 0) until the HUD label reaches ~target %. */
export async function wheelZoomTo(page: Page, targetPct: number): Promise<void> {
  const { x, y } = await stageCenter(page);
  await page.mouse.move(x, y);
  for (let i = 0; i < 12; i++) {
    const cur = await zoomLabelValue(page);
    if (cur >= targetPct * 0.97 && cur <= targetPct * 1.03) break;
    const ratio = targetPct / Math.max(1, cur);
    await page.mouse.wheel(0, -Math.log(ratio) / 0.002);
    await page.waitForTimeout(250);
  }
}

/** Resolves when `fn` stays unchanged for `quietMs` (polling), or throws after `maxMs`. */
export async function settle(page: Page, fn: () => number, quietMs = 1200, maxMs = 15000): Promise<number> {
  let last = fn();
  let since = Date.now();
  const start = Date.now();
  while (Date.now() - since < quietMs) {
    await page.waitForTimeout(100);
    const cur = fn();
    if (cur !== last) {
      last = cur;
      since = Date.now();
    }
    if (Date.now() - start > maxMs) throw new Error('did not settle');
  }
  return last;
}

export async function setFocusMode(page: Page, mode: 'off' | 'dim' | 'blur'): Promise<void> {
  const root = page.locator('.collage-canvas-root');
  const want = (m: string) =>
    m === 'off' ? /^(?!.*(focus-dim|focus-blur))/ : m === 'dim' ? /focus-dim/ : /focus-blur/;
  for (let i = 0; i < 3; i++) {
    const cls = (await root.getAttribute('class')) ?? '';
    if (want(mode).test(cls)) return;
    const hudBtn = page.locator('.hud-btn[aria-pressed]');
    if (await hudBtn.isVisible()) {
      await hudBtn.click();
    } else {
      await page.locator('.topbar-focus-btn').click();
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`cannot reach focus mode ${mode}`);
}
