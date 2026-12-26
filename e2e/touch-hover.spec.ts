import { test, expect, type Page } from '@playwright/test';
import { buildTmdbProject, canvasLocator, mockTmdbImages, seedProject, settle, quadGrid } from './support/fixtures.ts';

/** Counts vermilion pixels (hover ring rgba(220,104,75,.78)) on the (flat blue-grey) canvas. */
async function hoverAccentPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const c = document.querySelector('canvas.collage-canvas-el') as HTMLCanvasElement;
    const ctx = document.createElement('canvas');
    ctx.width = c.width;
    ctx.height = c.height;
    const g = ctx.getContext('2d')!;
    g.drawImage(c, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 135 && d[i] - d[i + 2] > 65 && d[i + 1] > 70 && d[i + 1] < 190) n++;
    }
    return n;
  });
}

const sessions = new WeakMap<Page, Promise<import('@playwright/test').CDPSession>>();

async function touch(page: Page, type: 'touchStart' | 'touchMove' | 'touchEnd', points: Array<{ x: number; y: number }>) {
  if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
  const client = await sessions.get(page)!;
  await client.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : points.map((p, i) => ({ x: p.x, y: p.y, id: i })),
  });
}

test.describe('touch & hover (#57 caso 3)', () => {
  test('dopo drag e pinch touch non resta il bordo di hover', async ({ page, context }) => {
    const log = await mockTmdbImages(context, { flat: true });
    await seedProject(context, buildTmdbProject(4, quadGrid));
    await page.goto('./');
    await page.getByRole('button', { name: 'Tela' }).click();
    const canvas = canvasLocator(page);
    await expect(canvas).toBeVisible();
    await settle(page, log.total);

    // niente overflow orizzontale su viewport mobile
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator('.mobile-bottom-nav')).toBeVisible();

    const box = (await canvas.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    const baseline = await hoverAccentPixels(page);
    const noHover = async (step: string) => {
      await expect(page.locator('.viewport-stage')).not.toHaveClass(/has-slot-hover/);
      const after = await hoverAccentPixels(page);
      // l'anello hover vermiglio e' ~centinaia di pixel: persistente = regressione (#56)
      expect(after, `${step}: accent baseline=${baseline} after=${after}`).toBeLessThanOrEqual(baseline + 50);
    };

    // drag con un dito che parte sopra uno slot (pan, nessuna selezione)
    await touch(page, 'touchStart', [{ x: cx - 40, y: cy - 40 }]);
    for (let i = 1; i <= 6; i++) await touch(page, 'touchMove', [{ x: cx - 40 + i * 6, y: cy - 40 + i * 5 }]);
    await touch(page, 'touchEnd', []);
    await page.waitForTimeout(500);
    await noHover('dopo drag');

    // pinch-in (zoom out) con due dita, cosi' i bordi degli slot restano visibili
    await touch(page, 'touchStart', [{ x: cx - 90, y: cy }, { x: cx + 90, y: cy }]);
    for (let i = 1; i <= 6; i++) {
      await touch(page, 'touchMove', [{ x: cx - 90 + i * 8, y: cy }, { x: cx + 90 - i * 8, y: cy }]);
    }
    await touch(page, 'touchEnd', []);
    await page.waitForTimeout(800);
    await settle(page, log.total);
    await noHover('dopo pinch');
  });
});
