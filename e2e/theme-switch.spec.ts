import { test, expect } from '@playwright/test';
import { buildTmdbProject, mockTmdbImages, seedProject } from './support/fixtures.ts';

test.describe('theme switch & Camera Oscura UI (#24)', () => {
  test('wordmark misto, switch Chiaro/Scuro/Segui dispositivo e persistenza al reload', async ({ page, context }) => {
    await mockTmdbImages(context);
    await seedProject(context, buildTmdbProject(4));
    await page.goto('./');

    // Mixed Serif + Sans wordmark
    await expect(page.locator('h1 .brand-word-serif')).toHaveText('Poster');
    await expect(page.locator('h1 .brand-word-sans')).toHaveText('Grid');

    // Open Impostazioni -> Chiaro (tavolo luminoso #eae5de)
    await page.getByRole('button', { name: 'Impostazioni' }).click();
    await page.getByRole('button', { name: /^Chiaro/i }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light');
    const lightStageBg = await page.locator('.viewport-stage').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightStageBg).toBe('rgb(234, 229, 222)');

    // Persist across reload without falling back
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light');

    // Switch to Scuro (camera oscura #0d0c0c)
    await page.getByRole('button', { name: 'Impostazioni' }).click();
    await page.getByRole('button', { name: /^Scuro/i }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    const darkStageBg = await page.locator('.viewport-stage').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(darkStageBg).toBe('rgb(13, 12, 12)');

    // Back to Segui dispositivo removes localStorage key
    await page.getByRole('button', { name: /Segui dispositivo/i }).click();
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
    const stored = await page.evaluate(() => localStorage.getItem('ps_theme_v1'));
    expect(stored).toBeNull();
  });
});
