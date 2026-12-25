import { test, expect } from '@playwright/test';
import {
  buildTmdbProject,
  canvasLocator,
  meanAbsDiff,
  mockTmdbImages,
  sampleCanvas,
  seedProject,
  settle,
  stageCenter,
  wheelZoomTo,
  zoomLabelValue,
} from './support/fixtures.ts';

test.describe('zoom LOD stability (#57 caso 1)', () => {
  test('zoom 300%, pan e rotella: le richieste si fermano e i pixel non oscillano', async ({ page, context }) => {
    const log = await mockTmdbImages(context);
    await seedProject(context, buildTmdbProject(12));
    await page.goto('./');
    await expect(canvasLocator(page)).toBeVisible();

    await settle(page, log.total);
    const initialTotal = log.total();
    expect(initialTotal).toBeGreaterThan(0);

    await wheelZoomTo(page, 300);
    expect(await zoomLabelValue(page)).toBeGreaterThanOrEqual(280);

    const gestures = async () => {
      const { x, y } = await stageCenter(page);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 120, y + 60, { steps: 8 });
      await page.mouse.move(x - 120, y - 60, { steps: 8 });
      await page.mouse.up();
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(200);
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(200);
    };

    await gestures();
    const afterFirst = await settle(page, log.total);

    // Tutte le URL richieste una sola volta (nessun loop di eviction/refetch LRU)
    const maxPerUrl = Math.max(...log.counts.values());
    expect(maxPerUrl, JSON.stringify([...log.counts])).toBeLessThanOrEqual(2);

    // Ripetere gli stessi gesti non deve generare nuovo traffico (cache riusata)
    await gestures();
    const afterSecond = await settle(page, log.total);
    expect(afterSecond - afterFirst, 'nuove richieste dopo gesti ripetuti').toBeLessThanOrEqual(0);

    // Pixel stabili a riposo tra frame successivi
    await page.mouse.move(5, 5);
    await page.waitForTimeout(500);
    const a = await sampleCanvas(page);
    await page.waitForTimeout(400);
    const b = await sampleCanvas(page);
    await page.waitForTimeout(400);
    const c = await sampleCanvas(page);
    expect(meanAbsDiff(a, b)).toBeLessThan(0.5);
    expect(meanAbsDiff(b, c)).toBeLessThan(0.5);
    expect(Math.max(...a)).toBeGreaterThan(30); // il canvas non e' vuoto
  });
});
