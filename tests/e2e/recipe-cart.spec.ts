import { test, expect } from "@playwright/test";

// Regression: the cart icon on the recipe screen used to toggle the
// supermarket list silently — no panel opened, and on touch devices the
// sticky :hover rule hid the active state, so the tap looked like a no-op.
test("the cart icon on a recipe confirms the add and links to the list", async ({ page }) => {
  await page.goto("/");
  await page.fill("#pin-input", "1234");
  await page.click("#pin-submit");
  await page.fill("#search-input", "karrykylling");
  await page.locator('[data-testid="recipe-card"]').first().click();
  await expect(page.locator("#screen-recipe")).toBeVisible();

  const cart = page.locator('[data-testid="add-to-supermarket"]');
  await cart.click();

  const notice = page.locator('[data-testid="cart-added-inline"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("4 raciones");
  await expect(cart).toHaveAttribute("aria-pressed", "true");

  // Active state must stay visible while the pointer is still over the button.
  await cart.hover();
  const bg = await cart.evaluate((b) => getComputedStyle(b).backgroundColor);
  const accent = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.background = "var(--accent)";
    document.body.append(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  });
  expect(bg).toBe(accent);

  await page.click('[data-testid="cart-go-to-list"]');
  await expect(page.locator("#screen-supermarket")).toBeVisible();
  await expect(page.locator('[data-testid="sm-recipe"]')).toHaveCount(1);

  // Back on the recipe, a second tap removes it and closes the notice.
  await page.goBack();
  await expect(page.locator("#screen-recipe")).toBeVisible();
  await page.click('[data-testid="add-to-supermarket"]');
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[data-testid="add-to-supermarket"]')).toHaveAttribute("aria-pressed", "false");
});
