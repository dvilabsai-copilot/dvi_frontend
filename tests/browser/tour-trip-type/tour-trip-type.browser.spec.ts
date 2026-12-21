import { test, expect } from '@playwright/test';

/** Browser testing for the real shared Trip Type component under all four
 * role contexts. The role layouts themselves still require authenticated QA. */
const panels = [
  ['accounts', 'Accounts'],
  ['travel-expert', 'Travel Expert'],
  ['agent', 'Agent'],
  ['super-admin', 'Super Admin'],
] as const;
const screens = [
  ['desktop', 1280, 900],
  ['mobile', 360, 780],
] as const;

for (const [panel, label] of panels) {
  for (const [device, width, height] of screens) {
    test(`${label}: ${device} layout with active Tour and disabled placeholders`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/tests/browser/tour-trip-type/index.html?panel=${panel}&trip=outstation`);
      await expect(page.getByRole('heading', { name: label })).toBeVisible();
      const group = page.getByRole('group', { name: 'Trip Type' });
      const buttons = group.getByRole('button');
      await expect(buttons).toHaveCount(3);
      await expect(buttons.nth(0)).toHaveText('Up coming...');
      await expect(buttons.nth(1)).toHaveText('Tour');
      await expect(buttons.nth(2)).toHaveText('Up coming...');
      await expect(buttons.nth(0)).toBeDisabled();
      await expect(buttons.nth(2)).toBeDisabled();
      await expect(buttons.nth(1)).toBeEnabled();
      await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
      await expect(buttons.nth(1)).toHaveCSS('background-color', 'rgb(190, 24, 93)');
      await expect(buttons.nth(1)).toHaveCSS('box-shadow', 'none');
      expect(await buttons.nth(1).evaluate(button => getComputedStyle(button, '::after').content)).toBe('none');
      await expect(page.getByTestId('trip-mode')).toHaveText('outstation');
      const boxes = await Promise.all([0, 1, 2].map(i => buttons.nth(i).boundingBox()));
      expect(boxes.every(Boolean)).toBe(true);
      expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(2);
      expect(Math.abs(boxes[1]!.y - boxes[2]!.y)).toBeLessThan(2);
      expect(Math.abs(boxes[0]!.width - boxes[1]!.width)).toBeLessThan(1);
      expect(Math.abs(boxes[1]!.width - boxes[2]!.width)).toBeLessThan(1);
      const partner = await page.getByRole('combobox', { name: 'Partner' }).boundingBox();
      expect(partner).toBeTruthy();
      if (device === 'desktop') {
        expect(boxes[0]!.x).toBeGreaterThan(partner!.x + partner!.width);
        expect(Math.abs(boxes[0]!.y - partner!.y)).toBeLessThan(2);
      } else {
        expect(boxes[0]!.y).toBeGreaterThan(partner!.y + partner!.height);
      }
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }
}

for (const trip of ['local', 'transfer'] as const) {
  test(`restored ${trip} is preserved on load and can switch to Tour without a popup`, async ({ page }) => {
    await page.goto(`/tests/browser/tour-trip-type/index.html?panel=accounts&trip=${trip}&explicitModes`);
    await expect(page.getByTestId('trip-mode')).toHaveText(trip);
    await expect(page.locator('.dvi-transport-trip-type-legacy-note')).toHaveCount(0);
    const tour = page.getByRole('button', { name: 'Tour' });
    await expect(tour).toHaveAttribute('aria-pressed', 'false');
    let dialogSeen = false;
    page.on('dialog', async dialog => { dialogSeen = true; await dialog.dismiss(); });
    await tour.click();
    expect(dialogSeen).toBe(false);
    await expect(page.getByTestId('trip-mode')).toHaveText('outstation');
    await expect(tour).toHaveAttribute('aria-pressed', 'true');
  });
}
