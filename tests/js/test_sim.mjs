import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  tokenize,
  scoreRecipe,
  searchRecipes,
} from "../../assets/js/sim/search.mjs";
import {
  scaleFactor,
  scaleQuantity,
  scaleIngredients,
} from "../../assets/js/sim/scaling.mjs";
import {
  createCookingState,
  currentStep,
  advance,
  back,
  allDone,
} from "../../assets/js/sim/cooking-state.mjs";
import { verifyPin, isValidPinFormat } from "../../assets/js/sim/pin.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, "..", "..");

async function loadIndex() {
  const raw = await readFile(resolve(REPO, "data/index.json"), "utf8");
  return JSON.parse(raw);
}

test("tokenize splits by whitespace and commas, lowercases, drops empties", () => {
  assert.deepEqual(tokenize("Salmon, Spinach  Lemon"), ["salmon", "spinach", "lemon"]);
  assert.deepEqual(tokenize(""), []);
  assert.deepEqual(tokenize(null), []);
});

test("searchRecipes with empty query returns every recipe", async () => {
  const index = await loadIndex();
  const results = searchRecipes(index, "");
  assert.equal(results.length, index.recipe_count);
});

test("searchRecipes ranks title match ahead of ingredient match", async () => {
  const index = await loadIndex();
  const cheesecake = { title: "Classic Cheesecake", original_title: "", ingredient_names: ["eggs"], tags: [] };
  const other = { title: "Beef Curry", original_title: "", ingredient_names: ["cheesecake"], tags: [] };
  const terms = tokenize("cheesecake");
  assert.ok(scoreRecipe(cheesecake, terms) > scoreRecipe(other, terms));
});

test("searchRecipes finds a recipe by ingredient name", async () => {
  const index = await loadIndex();
  const results = searchRecipes(index, "chicken");
  const slugs = results.map((r) => r.slug);
  assert.ok(slugs.includes("fruity-curry-chicken"), slugs.join(","));
});

test("scaleFactor computes target/base and guards against bad inputs", () => {
  assert.equal(scaleFactor(4, 2), 0.5);
  assert.equal(scaleFactor(4, 8), 2);
  assert.equal(scaleFactor(0, 4), 1);
  assert.equal(scaleFactor(4, "x"), 1);
});

test("scaleQuantity scales numeric qty and leaves non-scalable units alone", () => {
  assert.equal(scaleQuantity(300, "g", 0.5), 150);
  assert.equal(scaleQuantity(1, "handful", 0.5), 1);
  assert.equal(scaleQuantity(1, "to taste", 0.5), 1);
});

test("scaleIngredients: rice 300 g at 4 → 150 g at 2", () => {
  const scaled = scaleIngredients(
    [{ name: "basmati rice", quantity: 300, unit: "g" }],
    4,
    2,
  );
  assert.equal(scaled[0].quantity, 150);
  assert.equal(scaled[0].unit, "g");
});

test("cooking state: advance marks previous complete and moves forward", () => {
  const state = createCookingState({
    steps: [
      { step_number: 1, title: "a", instruction: "A" },
      { step_number: 2, title: "b", instruction: "B" },
      { step_number: 3, title: "c", instruction: "C" },
    ],
  });
  assert.equal(currentStep(state).step_number, 1);
  advance(state);
  assert.equal(state.currentIndex, 1);
  assert.equal(state.completed.has(0), true);
  back(state);
  assert.equal(state.currentIndex, 0);
});

test("cooking state: advance at the last step stays put and allDone flips", () => {
  const state = createCookingState({
    steps: [{ step_number: 1, title: "only", instruction: "x" }],
  });
  advance(state);
  assert.equal(state.currentIndex, 0);
  assert.equal(allDone(state), true);
});

test("verifyPin rejects wrong, accepts right, rejects empty", () => {
  assert.equal(verifyPin("1234", "1234"), true);
  assert.equal(verifyPin("1234", "9999"), false);
  assert.equal(verifyPin("1234", ""), false);
  assert.equal(verifyPin("", "1234"), false);
});

test("isValidPinFormat only accepts 4–6 digits", () => {
  assert.equal(isValidPinFormat("1234"), true);
  assert.equal(isValidPinFormat("123456"), true);
  assert.equal(isValidPinFormat("1"), false);
  assert.equal(isValidPinFormat("abcd"), false);
});
