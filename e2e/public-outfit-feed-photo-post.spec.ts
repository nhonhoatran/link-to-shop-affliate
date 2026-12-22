/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { firstSlide } from './support/feed-photo-helpers';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 860 },
] as const;

// /looks always renders the feed, whatever the home page mode is set to.
test.describe('photo posts', () => {
  test.describe('mobile 390x844', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('a post shows only the lookbook and never scrolls sideways', async ({ page }) => {
      await page.goto('/looks');
      const slide = firstSlide(page);
      await expect(slide.locator('[data-lookbook], iframe')).toHaveCount(1);
      await expect(slide.getByRole('button', { name: /^Ảnh / })).toHaveCount(0);
      const sideways = await slide.evaluate((el) =>
        [el, ...el.querySelectorAll('*')].filter((node) => {
          const overflow = getComputedStyle(node).overflowX;
          return (overflow === 'auto' || overflow === 'scroll') && node.scrollWidth > node.clientWidth;
        }).length,
      );
      expect(sideways, 'elements of the post that scroll sideways').toBe(0);
    });

    test('"Mua đồ" lists every item with sponsored links in new tabs, and Esc closes it', async ({ page }) => {
      await page.goto('/looks');
      const shop = firstSlide(page).getByRole('button', { name: /^Mua đồ trong outfit/ });
      const itemCount = Number((await shop.getAttribute('aria-label'))?.match(/\((\d+) món\)/)?.[1]);
      expect(itemCount, 'item count in the Mua đồ label').toBeGreaterThan(0);

      await shop.click();
      const sheet = page.locator('dialog[open]');
      await expect(sheet).toBeVisible();
      const buyLinks = sheet.getByRole('link', { name: /^Mua ngay / });
      await expect(buyLinks).toHaveCount(itemCount);
      for (const link of await buyLinks.all()) {
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /sponsored/);
      }

      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(shop).toBeFocused();
    });
  });

  for (const viewport of VIEWPORTS) {
    test(`an item link on the lookbook photo is clickable at ${viewport.width}px, not under the caption`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/looks');
      const card = firstSlide(page).locator('a[data-item-id]:not([data-hotspot])').first();
      await expect(card, 'an item card on the lookbook photo').toBeAttached();
      await card.scrollIntoViewIfNeeded();

      const hit = await card.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('a')?.getAttribute('data-item-id') ?? null;
      });
      expect(hit).toBe(await card.getAttribute('data-item-id'));
    });
  }
});
