import { test, expect } from '@playwright/test';

test.describe('Onboarding guidato (#23)', () => {
  test('desktop: auto-apre alla prima visita, mostra conferma inline su Esc/Salta e si riapre da ?', async ({ page }) => {
    await page.goto('./');
    const dialog = page.locator('dialog.onboarding-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 1, name: 'Benvenuto in PosterGrid' })).toBeVisible();

    // Advance one step and back
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await expect(dialog.getByRole('heading', { level: 1, name: 'Aggiungi i tuoi film' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Indietro' }).click();

    // Esc intercepts with inline confirmation
    await page.keyboard.press('Escape');
    const confirmBar = dialog.locator('.onboarding-confirm-bar');
    await expect(confirmBar).toBeVisible();
    await expect(confirmBar).toContainText('icona ?');

    // Confirm exit persists flag across reload
    await dialog.getByRole('button', { name: 'Esci dalla guida' }).click();
    await expect(dialog).not.toBeVisible();

    await page.reload();
    await expect(dialog).not.toBeVisible();

    // Reopen manually from desktop ? button
    await page.getByRole('button', { name: 'Guida introduttiva' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 1, name: 'Benvenuto in PosterGrid' })).toBeVisible();

    // Advance to last screen and verify Configura TMDB opens Settings
    for (let i = 0; i < 5; i += 1) {
      await dialog.getByRole('button', { name: 'Avanti' }).click();
    }
    await expect(dialog.getByRole('heading', { level: 1, name: 'Chiave TMDB e privacy' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Configura TMDB' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Impostazioni' })).toBeVisible();
  });

  test.describe('viewport mobile', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('mobile: mostra wireframe mobile, conferma inline e riapertura dal menu hamburger', async ({ page }) => {
      await page.goto('./');
      const dialog = page.locator('dialog.onboarding-dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.onboarding-wireframe-mobile')).toBeVisible();

      await dialog.getByRole('button', { name: 'Salta' }).click();
      const confirmBar = dialog.locator('.onboarding-confirm-bar');
      await expect(confirmBar).toBeVisible();
      await expect(confirmBar).toContainText('menu in alto a sinistra');
      await dialog.getByRole('button', { name: 'Esci dalla guida' }).click();
      await expect(dialog).not.toBeVisible();

      // Reopen from mobile hamburger drawer
      await page.getByRole('button', { name: 'Apri menu raccolta' }).click();
      await page.getByRole('button', { name: 'Guida introduttiva' }).click();
      await expect(dialog).toBeVisible();
    });
  });
});
