import test from "node:test";
import assert from "node:assert/strict";

import { classifyDiet } from "../../assets/js/sim/diet.mjs";
import {
  filterRecipes,
  facetCounts,
  cuisinesByFrequency,
} from "../../assets/js/sim/filters.mjs";

// --- diet classification --------------------------------------------------

test("classifyDiet returns 'fish' when a sea protein appears", () => {
  assert.equal(classifyDiet({ ingredientNames: ["salmon", "lemon"] }), "fish");
  assert.equal(classifyDiet({ ingredientNames: ["shrimp", "garlic"] }), "fish");
  assert.equal(classifyDiet({ ingredientNames: ["anchovies", "capers"] }), "fish");
});

test("classifyDiet returns 'meat' for land-animal flesh (incl. cured)", () => {
  assert.equal(classifyDiet({ ingredientNames: ["chicken breast"] }), "meat");
  assert.equal(classifyDiet({ ingredientNames: ["ground beef"] }), "meat");
  assert.equal(classifyDiet({ ingredientNames: ["bacon", "egg"] }), "meat");
  assert.equal(classifyDiet({ ingredientNames: ["chorizo"] }), "meat");
});

test("classifyDiet only falls back to tags when ingredients are silent", () => {
  assert.equal(
    classifyDiet({ tags: ["vegan"], ingredientNames: ["rice", "beans"] }),
    "vegan",
  );
  // Ingredient truth beats an aspirational tag
  assert.equal(
    classifyDiet({ tags: ["vegetarian"], ingredientNames: ["chicken stock"] }),
    "meat",
  );
});

test("classifyDiet returns 'vegetarian' when dairy/egg/honey show up", () => {
  assert.equal(classifyDiet({ ingredientNames: ["butter", "flour"] }), "vegetarian");
  assert.equal(classifyDiet({ ingredientNames: ["eggs", "sugar"] }), "vegetarian");
});

test("classifyDiet defaults to 'vegan' when nothing animal is named", () => {
  assert.equal(classifyDiet({ ingredientNames: ["tofu", "soy sauce"] }), "vegan");
  assert.equal(classifyDiet({ ingredientNames: ["chickpeas", "cumin"] }), "vegan");
});

// --- filterRecipes --------------------------------------------------------

const idx = {
  recipes: [
    { slug: "a", title: "Butter Chicken",   cuisine: "Indian",  diet: "meat",
      ingredient_names: ["chicken", "butter"], tags: ["chicken"] },
    { slug: "b", title: "Paneer Masala",    cuisine: "Indian",  diet: "vegetarian",
      ingredient_names: ["paneer", "tomato"], tags: ["vegetarian"] },
    { slug: "c", title: "Tofu Curry",       cuisine: "Thai",    diet: "vegan",
      ingredient_names: ["tofu"], tags: ["vegan"] },
    { slug: "d", title: "Shrimp Pad Thai",  cuisine: "Thai",    diet: "fish",
      ingredient_names: ["shrimp"], tags: [] },
    { slug: "e", title: "Caprese Salad",    cuisine: "Italian", diet: "vegetarian",
      ingredient_names: ["mozzarella", "tomato"], tags: ["vegetarian"] },
  ],
};

test("filterRecipes with no filters returns everything", () => {
  const out = filterRecipes(idx, {});
  assert.equal(out.length, 5);
});

test("filterRecipes with one diet narrows to that diet", () => {
  const vegetarians = filterRecipes(idx, { diets: ["vegetarian"] });
  assert.deepEqual(vegetarians.map((r) => r.slug).sort(), ["b", "e"]);
});

test("filterRecipes with two diets is OR across the set", () => {
  const out = filterRecipes(idx, { diets: ["vegetarian", "vegan"] });
  assert.deepEqual(out.map((r) => r.slug).sort(), ["b", "c", "e"]);
});

test("filterRecipes intersects diet AND cuisine", () => {
  const out = filterRecipes(idx, { diets: ["vegetarian"], cuisines: ["Italian"] });
  assert.deepEqual(out.map((r) => r.slug), ["e"]);
});

test("filterRecipes composes with a text query", () => {
  const out = filterRecipes(idx, { query: "chicken", diets: ["meat"] });
  assert.ok(out.some((r) => r.slug === "a"));
  assert.ok(!out.some((r) => r.slug === "c"));
});

// --- facetCounts ----------------------------------------------------------

test("facetCounts.byDiet ignores the current diet filter (but respects cuisine + query)", () => {
  const { byDiet } = facetCounts(idx, { diets: ["fish"], cuisines: ["Thai"] });
  // Diet counts within Thai cuisine, regardless of the active diet filter
  assert.equal(byDiet.get("vegan"), 1);
  assert.equal(byDiet.get("fish"), 1);
  assert.equal(byDiet.get("meat") || 0, 0);
});

test("facetCounts.byCuisine ignores the current cuisine filter", () => {
  const { byCuisine } = facetCounts(idx, { diets: ["vegetarian"], cuisines: ["Italian"] });
  assert.equal(byCuisine.get("Indian"), 1);
  assert.equal(byCuisine.get("Italian"), 1);
});

test("cuisinesByFrequency is ordered by count desc", () => {
  const list = cuisinesByFrequency(idx);
  assert.equal(list[0].name, "Indian");
  assert.equal(list[0].count, 2);
  assert.equal(list[1].name, "Thai");
  assert.equal(list[1].count, 2);
});
