// Pure aggregation: take N already-scaled recipes + a Set of checked ingredient
// keys + flags, return an aisle-grouped shopping list.
//
// Two recipes that each call for "onion" + "pcs" merge into one row with the
// quantities summed. Same ingredient name under a different unit stays
// separate — "oil 2 tbsp" and "oil 100 ml" are different things in a cart.
//
// `ingredientKey(ingredient)` is the stable identifier used everywhere else
// (check-state, UI data-attributes). Changing its shape is a breaking change.

import { AISLE_ORDER, aisleRank } from "./aisles.mjs";

export function ingredientKey(ing) {
  const name = String(ing?.name || "").trim().toLowerCase();
  const unit = String(ing?.unit || "").trim().toLowerCase();
  return `${name}|${unit}`;
}

function normalizedAisle(aisle) {
  const a = String(aisle || "other").toLowerCase();
  return AISLE_ORDER.includes(a) ? a : "other";
}

export function aggregateShoppingList(
  scaledRecipes,
  { hidePantryStaples = false, checkedKeys = new Set() } = {},
) {
  const byKey = new Map();

  for (const recipe of scaledRecipes || []) {
    const ings = recipe?.ingredients || [];
    for (const ing of ings) {
      if (hidePantryStaples && ing.pantry_staple) continue;
      const key = ingredientKey(ing);
      const prev = byKey.get(key);
      const qty = typeof ing.quantity === "number" ? ing.quantity : null;
      const aisle = normalizedAisle(ing.aisle);

      if (!prev) {
        byKey.set(key, {
          key,
          name: ing.name,
          unit: ing.unit || "",
          aisle,
          quantity: qty,
          pantry_staple: !!ing.pantry_staple,
          optional: !!ing.optional,
          sources: [{ slug: recipe.slug, title: recipe.title, quantity: qty }],
          checked: checkedKeys.has(key),
        });
      } else {
        // Keep the first-seen aisle; if a later recipe disagrees, the first
        // wins (tie-breaker is arbitrary but has to be stable).
        if (qty != null && prev.quantity != null) prev.quantity += qty;
        else if (qty != null && prev.quantity == null) prev.quantity = qty;
        prev.sources.push({ slug: recipe.slug, title: recipe.title, quantity: qty });
        // 'optional' becomes false the moment any recipe marks it non-optional.
        prev.optional = prev.optional && !!ing.optional;
      }
    }
  }

  const groups = new Map();
  for (const item of byKey.values()) {
    const bucket = groups.get(item.aisle) || [];
    bucket.push(item);
    groups.set(item.aisle, bucket);
  }

  for (const bucket of groups.values()) {
    bucket.sort((a, b) => a.name.localeCompare(b.name));
  }

  return [...groups.entries()]
    .sort(([a], [b]) => aisleRank(a) - aisleRank(b))
    .map(([aisle, items]) => ({ aisle, items }));
}

export function countOutstanding(list) {
  let total = 0;
  for (const group of list || []) {
    for (const item of group.items) {
      if (!item.checked) total += 1;
    }
  }
  return total;
}
