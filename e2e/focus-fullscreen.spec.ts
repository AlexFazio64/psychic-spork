import { test, expect, type Page } from '@playwright/test';
import {
  OTHER_REGION,
  SELECTED_REGION,
  buildTmdbProject,
  canvasLocator,
  mockTmdbImages,
  quadGrid,
  regionStats,
  seedProject,
  setFocusMode,
  settle,
  stageCenter,
  wheelZoomTo,
} from './support/fixtures.ts';

async function selectTopLeft(page: import('@playwright/test').Page) {
  const { box } = await stageCenter(page);
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.move(5, 5); // via dall'hover
  await page.waitForTimeout(400);
}

async function measure(page: import('@playwright/test').Page) {
  await page.waitForTimeout(500);
  return { sel: await regionStats(page, SELECTED_REGION), other: await regionStats(page, OTHER_REGION) };
}

/**
 * Il pulsante Focus vive solo nell'HUD fullscreen (in vista normale l'HUD e' nascosto, lo zoom e' nella TopBar),
 * ma la modalita' resta attiva dopo l'uscita: per la vista normale la impostiamo in fullscreen e poi usciamo.
 */
async function applyFocus(page: Page, mode: 'off' | 'dim' | 'blur', wantFullscreen: boolean, zoom: number) {
  const main = page.locator('main.viewport-column');
  if ((await main.getAttribute('data-fullscreen')) !== 'true') {
    await page.getByRole('button', { name: 'Schermo intero' }).click();
    await expect(main).toHaveAttribute('data-fullscreen', 'true');
    await page.waitForTimeout(400);
  }
  await setFocusMode(page, mode);
  if (!wantFullscreen) {
    await page.getByRole('button', { name: 'Esci da schermo intero' }).click();
    await expect(main).toHaveAttribute('data-fullscreen', 'false');
    await page.waitForTimeout(400);
  }
  if (zoom) await wheelZoomTo(page, zoom);
}

for (const fullscreen of [false, true]) {
  for (const zoom of [0, 300]) {
    test(`focus dim/blur coerente — ${fullscreen ? 'fullscreen' : 'vista normale'}, zoom ${zoom || 'fit'}`, async ({ page, context }) => {
      const log = await mockTmdbImages(context);
      await seedProject(context, buildTmdbProject(4, quadGrid));
      await page.goto('./');
      await expect(canvasLocator(page)).toBeVisible();
      await settle(page, log.total);
      await selectTopLeft(page);

      await applyFocus(page, 'off', fullscreen, zoom);
      await settle(page, log.total);
      await page.mouse.move(5, 5);
      const off = await measure(page);
      await applyFocus(page, 'dim', fullscreen, zoom);
      const dim = await measure(page);
      await applyFocus(page, 'blur', fullscreen, zoom);
      const blur = await measure(page);

      // slot selezionato: invariato
      expect(Math.abs(dim.sel.luma - off.sel.luma)).toBeLessThan(off.sel.luma * 0.1);
      expect(Math.abs(blur.sel.luma - off.sel.luma)).toBeLessThan(off.sel.luma * 0.1);

      // altri slot: scuriti sia con dim sia con blur
      expect(dim.other.luma).toBeLessThan(off.other.luma * 0.7);
      expect(blur.other.luma).toBeLessThan(off.other.luma * 0.7);

      // blur: i dettagli (bordi, normalizzati sulla luminanza) calano rispetto a dim
      const sharp = dim.other.edge / dim.other.luma;
      const soft = blur.other.edge / blur.other.luma;
      expect(soft, `edge/luma blur=${soft} dim=${sharp}`).toBeLessThan(sharp * 0.85);

      // spegnendo il focus lo scrim sparisce (confronto relativo a dim: dopo i toggle fullscreen/zoom
      // l'inquadratura puo' variare di pochi px, quindi non confrontiamo i valori assoluti con 'off')
      await applyFocus(page, 'off', fullscreen, zoom);
      const back = await measure(page);
      expect(back.other.luma).toBeGreaterThan(dim.other.luma * 1.3);
    });
  }
}
