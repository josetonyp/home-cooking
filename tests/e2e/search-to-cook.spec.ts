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

  // --- STEP 4b: the "Añadir al plan" icon opens the day picker (regression
  // test for the rerender-wipes-local-state bug — the picker's open-flag
  // used to live in a closure that rerender() replaced on every click).
  await page.click('[data-testid="add-to-plan"]');
  await expect(page.locator('[data-testid="plan-pick-inline"]')).toBeVisible();
  await expect(page.locator('[data-testid^="plan-pick-day-"]').first()).toBeVisible();
  // Close it so the rest of the journey continues from a clean state.
  await page.click('[data-testid="add-to-plan"]');
  await expect(page.locator('[data-testid="plan-pick-inline"]')).toHaveCount(0);
  step("plan_picker_opens");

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

  // --- STEP 9: navigate back to Search via the bottom tab bar
  await page.click('[data-testid="tab-search"]');
  await expect(page.locator("#screen-search")).toBeVisible();
  step("tab_search");

  // --- STEP 10: enter multi-select mode and tick the first two cards
  await page.fill("#search-input", "");
  await page.click('[data-testid="select-toggle"]');
  const cards = page.locator('[data-testid="recipe-card"]');
  await expect(cards.first()).toBeVisible();
  await cards.nth(0).click();
  await cards.nth(1).click();
  await expect(page.locator('[data-testid="card-checked"]')).toHaveCount(2);
  step("selected_two_cards");

  // --- STEP 11: push them into the shopping list
  await page.click('[data-testid="add-batch"]');
  step("added_batch_to_supermarket");

  // --- STEP 12: open the Supermarket tab, see both recipes listed
  await page.click('[data-testid="tab-supermarket"]');
  await expect(page.locator("#screen-supermarket")).toBeVisible();
  await expect(page.locator('[data-testid="sm-recipe"]')).toHaveCount(2);
  step("supermarket_has_two_recipes");

  // --- STEP 13: the aggregated list shows at least one aisle group
  await expect(page.locator('[data-testid="sm-groups"]')).toBeVisible();
  const itemCount = await page.locator('[data-testid="sm-item"]').count();
  expect(itemCount).toBeGreaterThan(0);
  step("supermarket_aggregates_ingredients");

  // --- STEP 14: tick one ingredient and verify the outstanding count drops
  const summaryBefore = (await page.locator('[data-testid="sm-summary"]').textContent()) || "";
  const beforeN = parseInt(summaryBefore.match(/(\d+)/)?.[1] || "0", 10);
  await page.locator('[data-testid="sm-check"]').first().check();
  const summaryAfter = (await page.locator('[data-testid="sm-summary"]').textContent()) || "";
  const afterN = parseInt(summaryAfter.match(/(\d+)/)?.[1] || "0", 10);
  expect(afterN).toBe(beforeN - 1);
  step("tick_lowers_outstanding");

  // --- STEP 15: hide pantry staples; the item count can only stay the same or shrink,
  // never grow — verify the invariant.
  const itemsBefore = await page.locator('[data-testid="sm-item"]').count();
  await page.locator('[data-testid="sm-hide-staples"]').check();
  const itemsAfter = await page.locator('[data-testid="sm-item"]').count();
  expect(itemsAfter).toBeLessThanOrEqual(itemsBefore);
  step("hide_pantry_staples_never_grows_list");

  // --- STEP 16: Clear list — the empty state appears
  page.once("dialog", (d) => d.accept());
  await page.click('[data-testid="sm-clear-list"]');
  await expect(page.locator('[data-testid="sm-empty"]')).toBeVisible();
  step("clear_list_empties_the_tab");

  // --- STEP 17: back to Search, open the collapsed Filters panel, tap the
  // Vegetarian diet chip, verify the result count drops.
  await page.click('[data-testid="tab-search"]');
  await expect(page.locator("#screen-search")).toBeVisible();
  const totalBefore = parseInt(
    (await page.locator('[data-testid="results-summary"]').textContent() || "0").match(/(\d+)/)?.[1] || "0",
    10);
  // Filters area starts collapsed; expand it so the chips become interactive.
  await page.click('[data-testid="filter-toggle"]');
  await expect(page.locator('[data-testid="filter-panel"]')).toBeVisible();
  await page.click('[data-testid="chip-diet-vegetarian"]');
  const vegOnly = parseInt(
    (await page.locator('[data-testid="results-summary"]').textContent() || "0").match(/(\d+)/)?.[1] || "0",
    10);
  expect(vegOnly).toBeGreaterThan(0);
  expect(vegOnly).toBeLessThan(totalBefore);
  step("diet_chip_filters");

  // --- STEP 18: stack a cuisine chip on top → result set shrinks again
  const indianChip = page.locator('[data-testid="chip-cuisine-indian"]');
  if (await indianChip.count()) {
    await indianChip.click();
    const narrowed = parseInt(
      (await page.locator('[data-testid="results-summary"]').textContent() || "0").match(/(\d+)/)?.[1] || "0",
      10);
    expect(narrowed).toBeLessThanOrEqual(vegOnly);
    step("cuisine_chip_narrows_within_diet");
  } else {
    step("cuisine_chip_narrows_within_diet_skipped");
  }

  // --- STEP 19: Clear filters restores the original count
  await page.click('[data-testid="clear-filters"]');
  const restored = parseInt(
    (await page.locator('[data-testid="results-summary"]').textContent() || "0").match(/(\d+)/)?.[1] || "0",
    10);
  expect(restored).toBe(totalBefore);
  step("clear_filters_restores_total");

  // --- STEP 20: open a recipe, then use the BROWSER back button to return
  // to Search. The URL round-trip proves hash routing is wired — not a
  // single-screen app that eats back-presses.
  await page.locator('[data-testid="recipe-card"]').first().click();
  await expect(page.locator("#screen-recipe")).toBeVisible();
  expect(page.url()).toMatch(/#\/recipe\//);
  await page.goBack();
  await expect(page.locator("#screen-search")).toBeVisible();
  expect(page.url()).toMatch(/#\/$/);
  step("browser_back_returns_to_search");

  // --- STEP 21: the browser forward button re-opens the same recipe.
  await page.goForward();
  await expect(page.locator("#screen-recipe")).toBeVisible();
  expect(page.url()).toMatch(/#\/recipe\//);
  step("browser_forward_restores_recipe");

  // --- STEP 22: enter Cooking Mode, confirm stepwise is the default and
  // the counter shows step 1.
  await page.click("#start-cooking");
  await expect(page.locator("#screen-cooking")).toBeVisible();
  await expect(page.locator('[data-testid="step-counter"]')).toHaveAttribute("data-index", "0");
  step("cooking_default_stepwise");

  // --- STEP 23: toggle to the all-steps view, verify every step is now
  // rendered on one page.
  await page.click('[data-testid="cook-mode-toggle"]');
  await expect(page.locator('[data-testid="all-steps"]')).toBeVisible();
  const stepCards = await page.locator('[data-testid="step-card"]').count();
  expect(stepCards).toBeGreaterThan(1);
  step("cooking_all_steps_visible");

  // --- STEP 24: toggle back to stepwise — one step at a time returns.
  await page.click('[data-testid="cook-mode-toggle"]');
  await expect(page.locator('[data-testid="step-counter"]')).toBeVisible();
  await expect(page.locator('[data-testid="all-steps"]')).toHaveCount(0);
  step("cooking_back_to_stepwise");

  // --- STEP 25: Plan tab shows 4 week blocks, each week groups its 7 days
  // into day-cards, and each week has an "Añadir todo a la compra" button.
  await page.click('[data-testid="tab-mealplan"]');
  await expect(page.locator("#screen-mealplan")).toBeVisible();
  const weekGrids = await page.locator('[data-testid^="mp-grid-"]').count();
  expect(weekGrids).toBe(4);
  // Each of those grids should contain 7 day-cards.
  const firstGrid = page.locator('[data-testid^="mp-grid-"]').first();
  await expect(firstGrid.locator('[data-testid^="mp-day-"]')).toHaveCount(7);
  const buildButtons = await page.locator('[data-testid^="mp-build-cart-"]').count();
  expect(buildButtons).toBe(4);
  step("mealplan_four_week_day_cards");

  // Final marker — the gate greps for exactly this format
  // eslint-disable-next-line no-console
  console.log(`E2E_PASSED steps=${steps.length}`);
});
