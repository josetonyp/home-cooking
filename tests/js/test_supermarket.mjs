import test from "node:test";
import assert from "node:assert/strict";

import {
  ingredientKey,
  aggregateShoppingList,
  countOutstanding,
} from "../../assets/js/sim/aggregation.mjs";
import { createSupermarketStore } from "../../assets/js/sim/supermarket-state.mjs";
import { aisleRank, AISLE_ORDER } from "../../assets/js/sim/aisles.mjs";

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

const RECIPE_RICE = {
  slug: "rice-a", title: "Rice A",
  servings: 4,
  ingredients: [
    { name: "basmati rice", quantity: 200, unit: "g", aisle: "pantry" },
    { name: "salt", quantity: 1, unit: "pinch", aisle: "spices", pantry_staple: true },
  ],
};
const RECIPE_RICE_TOO = {
  slug: "rice-b", title: "Rice B",
  servings: 4,
  ingredients: [
    { name: "basmati rice", quantity: 300, unit: "g", aisle: "pantry" },
    { name: "onion", quantity: 2, unit: "pcs", aisle: "produce" },
  ],
};
const RECIPE_CURRY = {
  slug: "curry", title: "Curry",
  servings: 4,
  ingredients: [
    { name: "onion", quantity: 1, unit: "pcs", aisle: "produce" },
    { name: "chicken", quantity: 400, unit: "g", aisle: "protein" },
    { name: "salt", quantity: 1, unit: "tsp", aisle: "spices", pantry_staple: true },
    { name: "cilantro", quantity: 1, unit: "handful", aisle: "produce", optional: true },
  ],
};

test("ingredientKey normalizes case + whitespace", () => {
  assert.equal(ingredientKey({ name: " Basmati Rice ", unit: "G" }), "basmati rice|g");
  assert.equal(ingredientKey({ name: "onion", unit: "pcs" }), "onion|pcs");
  assert.notEqual(
    ingredientKey({ name: "oil", unit: "tbsp" }),
    ingredientKey({ name: "oil", unit: "ml" }),
    "same name + different unit stays separate",
  );
});

test("aggregation merges same name+unit across recipes, sums quantity", () => {
  const list = aggregateShoppingList([RECIPE_RICE, RECIPE_RICE_TOO]);
  const pantry = list.find((g) => g.aisle === "pantry");
  const rice = pantry.items.find((i) => i.name === "basmati rice");
  assert.equal(rice.quantity, 500);
  assert.equal(rice.unit, "g");
  assert.equal(rice.sources.length, 2, "both recipes credited as sources");
});

test("aggregation separates same name under different unit", () => {
  const list = aggregateShoppingList([{
    slug: "x", title: "X", servings: 4,
    ingredients: [
      { name: "oil", quantity: 2, unit: "tbsp", aisle: "pantry" },
      { name: "oil", quantity: 100, unit: "ml", aisle: "pantry" },
    ],
  }]);
  const pantry = list.find((g) => g.aisle === "pantry");
  const names = pantry.items.filter((i) => i.name === "oil");
  assert.equal(names.length, 2, "oil tbsp and oil ml are two rows");
});

test("aggregation groups by aisle in canonical order", () => {
  const list = aggregateShoppingList([RECIPE_RICE, RECIPE_RICE_TOO, RECIPE_CURRY]);
  const aisles = list.map((g) => g.aisle);
  assert.deepEqual(
    aisles,
    aisles.slice().sort((a, b) => aisleRank(a) - aisleRank(b)),
    "aisle groups are in canonical order",
  );
  assert.ok(aisles.indexOf("produce") < aisles.indexOf("pantry"));
  assert.ok(aisles.indexOf("protein") < aisles.indexOf("spices"));
});

test("aggregation hides pantry staples when asked", () => {
  const unfiltered = aggregateShoppingList([RECIPE_CURRY]);
  const spices = unfiltered.find((g) => g.aisle === "spices");
  assert.ok(spices && spices.items.some((i) => i.name === "salt"), "salt visible by default");

  const filtered = aggregateShoppingList([RECIPE_CURRY], { hidePantryStaples: true });
  const noSpices = filtered.find((g) => g.aisle === "spices");
  assert.ok(!noSpices || noSpices.items.every((i) => i.name !== "salt"),
            "salt hidden with hidePantryStaples=true");
});

test("aggregation flags an ingredient as checked when its key is in checkedKeys", () => {
  const key = ingredientKey({ name: "basmati rice", unit: "g" });
  const list = aggregateShoppingList([RECIPE_RICE], {
    checkedKeys: new Set([key]),
  });
  const rice = list.find((g) => g.aisle === "pantry").items.find((i) => i.key === key);
  assert.equal(rice.checked, true);
});

test("countOutstanding counts rows that are NOT checked", () => {
  const key = ingredientKey({ name: "onion", unit: "pcs" });
  const list = aggregateShoppingList([RECIPE_CURRY], {
    checkedKeys: new Set([key]),
  });
  const total = list.flatMap((g) => g.items).length;
  assert.equal(countOutstanding(list), total - 1);
});

test("supermarket-state add/remove persists to injected storage", () => {
  const store = createSupermarketStore({ storage: fakeStorage() });
  store.add("curry", 6);
  assert.deepEqual(store.list(), { curry: { servings: 6 } });
  assert.ok(store.has("curry"));
  store.add("rice-a", 2);
  assert.equal(store.size(), 2);
  store.setServings("curry", 8);
  assert.equal(store.list().curry.servings, 8);
  store.remove("curry");
  assert.equal(store.size(), 1);
});

test("supermarket-state checked toggle round-trips", () => {
  const store = createSupermarketStore({ storage: fakeStorage() });
  store.toggleCheck("onion|pcs");
  assert.ok(store.checkedKeys().has("onion|pcs"));
  store.toggleCheck("onion|pcs");
  assert.ok(!store.checkedKeys().has("onion|pcs"));
});

test("supermarket-state clearList clears both list and checks", () => {
  const store = createSupermarketStore({ storage: fakeStorage() });
  store.add("curry", 4);
  store.toggleCheck("onion|pcs");
  store.clearList();
  assert.equal(store.size(), 0);
  assert.equal(store.checkedKeys().size, 0);
});

test("supermarket-state hideStaples toggles and persists", () => {
  const storage = fakeStorage();
  const a = createSupermarketStore({ storage });
  assert.equal(a.hideStaples(), false);
  a.setHideStaples(true);
  const b = createSupermarketStore({ storage });
  assert.equal(b.hideStaples(), true, "reloaded store reads the persisted flag");
});

test("AISLE_ORDER contains the eight MISSION-defined buckets", () => {
  for (const a of ["produce", "protein", "dairy", "bakery", "pantry", "spices", "frozen", "other"]) {
    assert.ok(AISLE_ORDER.includes(a), `missing aisle: ${a}`);
  }
});
