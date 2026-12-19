import { test, expect } from "@playwright/test";

// Regression: on wide screens the plan picker opened but scrollIntoView put
// its header ("Elige comida o cena…" + meal toggle) under the fixed top nav.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

test("on a wide screen the plan picker opens with its header below the nav", async ({ page }) => {
  await page.goto("/");
  await page.fill("#pin-input", "1234");
  await page.click("#pin-submit");
  await page.fill("#search-input", "karrykylling");
  await page.locator('[data-testid="recipe-card"]').first().click();
  await expect(page.locator("#screen-recipe")).toBeVisible();

  await page.click("#add-to-plan");
  const picker = page.locator('[data-testid="plan-pick-inline"]');
  await expect(picker).toBeVisible();

  // Wait for the smooth scroll to settle before measuring.
  await expect.poll(async () => {
    const a = await page.evaluate(() => scrollY);
    await page.waitForTimeout(150);
    return a === (await page.evaluate(() => scrollY));
  }).toBe(true);

  const navBottom = await page.locator(".nav-bar").evaluate((n) => n.getBoundingClientRect().bottom);
  const toggleTop = await page.locator('[data-testid="plan-pick-meal"]').evaluate((t) => t.getBoundingClientRect().top);
  const pickerTop = await picker.evaluate((p) => p.getBoundingClientRect().top);
  expect(pickerTop).toBeGreaterThanOrEqual(navBottom);
  expect(toggleTop).toBeGreaterThan(navBottom);
});
