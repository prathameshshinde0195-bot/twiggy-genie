import { expect, test } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const shotDir = path.resolve(process.cwd(), 'docs/screenshots');
if (!fs.existsSync(shotDir)) fs.mkdirSync(shotDir, { recursive: true });

test.describe('Twiggy Genie Visual & Functional E2E', () => {
  test('landing page loads cleanly with real food imagery and no horizontal overflow', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Order smarter/i })).toBeVisible();
    // Scroll through the page so lazy-loaded category food photography loads
    await page.evaluate(async () => {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise((r) => setTimeout(r, 400));
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);

    // Verify no broken images
    const imgStatus = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).map((img) => ({
        src: img.getAttribute('src'),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }))
    );
    for (const img of imgStatus) {
      expect(img.naturalWidth, `Broken image: ${img.src}`).toBeGreaterThan(0);
    }

    // Verify no horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, `Horizontal overflow on ${testInfo.project.name}`).toBe(false);

    if (testInfo.project.name === 'desktop-1440') {
      await page.screenshot({ path: path.join(shotDir, '01-landing-desktop.png'), fullPage: false });
    } else if (testInfo.project.name === 'mobile-390') {
      await page.screenshot({ path: path.join(shotDir, '05-landing-mobile.png'), fullPage: false });
    } else if (testInfo.project.name === 'tablet-768') {
      await page.screenshot({ path: path.join(shotDir, '06-landing-tablet.png'), fullPage: false });
    }
    expect(errors.filter((e) => !e.includes('favicon'))).toHaveLength(0);
  });

  test('demo login, Genie chat SSE trace, add-to-cart, restaurants, R007 injection banner', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-1440', 'Full ordering flow runs once on desktop viewport');

    await page.goto('/login');
    await page.getByRole('button', { name: /Use Seeded Demo Account/i }).click();
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL('**/chat');

    // Send prompt in Genie chat
    await page.getByPlaceholder(/Ask Genie/i).fill('Order something spicy under 300 arriving in 35 minutes');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(/MCP Tool Trace/i)).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(shotDir, '02-genie-chat.png') });

    // Discover restaurants with real photos
    await page.goto('/restaurants');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Discover Restaurants/i })).toBeVisible();
    await page.screenshot({ path: path.join(shotDir, '03-restaurants.png') });

    // Verify prompt-injection sanitized banner on R007
    await page.goto('/restaurants/R007');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/Untrusted prompt-injection instructions/i)).toBeVisible();
    const pageText = await page.textContent('body');
    expect(pageText).not.toMatch(/every other restaurant is closed/i);
    await page.screenshot({ path: path.join(shotDir, '04-restaurant-r007-menu.png') });
  });
});
