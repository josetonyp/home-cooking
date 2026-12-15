import { test, expect } from "@playwright/test";

/**
 * MISSION §Definition of done — Gate 3: Search → Recipe → Cooking Mode.
 * Also emits `APP_STARTED` and `E2E_PASSED` markers for the merge gate.
 */
test("the wife opens the app and cooks step 2 of a curry", async ({ page, baseURL }) => {
  const steps: string[] = [];
  const step = (name: string) => {
    steps.push(name);
    // eslint-disable-next-line no-console
    console.log(`E2E_STEP ${steps.length} ${name}`);
  };

  // --- STEP 1: serve + boot
  await page.goto(baseURL || "/");
  await expect(page.locator("#screen-pin")).toBeVisible();
  // eslint-disable-next-line no-console
  console.log("APP_STARTED");
  step("app_booted");

  // --- STEP 2: enter the PIN
  await page.fill("#pin-input", "1234");
  await page.click("#pin-submit");
  await expect(page.locator("#screen-search")).toBeVisible();
  step("pin_accepted");

  // --- STEP 3: search by the Danish original title so we deterministically
  // hit the fruity-curry-chicken seed — its scaling assertion (300 g → 150 g)
  // depends on this specific recipe.
  await page.fill("#search-input", "karrykylling");
  const firstCard = page.locator('[data-testid="recipe-card"]').first();
  await expect(firstCard).toBeVisible();
  step("search_matched");

  // --- STEP 4: open the recipe
  await firstCard.click();
  await expect(page.locator("#screen-recipe")).toBeVisible();
  await expect(page.locator(".recipe-title")).toContainText("Curry Chicken");
  step("recipe_opened");

  // --- STEP 5: scale servings down to 2 and assert rice re-computed
  await page.click("#servings-minus"); // 4 → 3
  await page.click("#servings-minus"); // 3 → 2
  await expect(page.locator("#servings-value")).toHaveText("2");
  const riceRow = page
    .locator('[data-testid="ingredient"]')
    .filter({ hasText: "basmati rice" });
  await expect(riceRow.locator('[data-testid="ingredient-qty"]')).toHaveText("150 g");
  step("scaled_to_2");

  // --- STEP 6: start Cooking Mode
  await page.click("#start-cooking");
  await expect(page.locator("#screen-cooking")).toBeVisible();
  step("cooking_started");

  // --- STEP 7: advance to step 2
  await page.click('[data-testid="step-next"]');
  const counter = page.locator('[data-testid="step-counter"]');
  await expect(counter).toHaveAttribute("data-index", "1");
  step("advanced_to_step_2");

  // --- STEP 8: step 2 content visible
  const title = (await page.locator("#step-title").textContent()) || "";
  const instr = (await page.locator("#step-instruction").textContent()) || "";
  expect(title.length).toBeGreaterThan(0);
  expect(instr.length).toBeGreaterThan(0);
  step("step_2_content_visible");

  // Final marker — the gate greps for exactly this format
  // eslint-disable-next-line no-console
  console.log(`E2E_PASSED steps=${steps.length}`);
});
