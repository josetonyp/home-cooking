// Pure scaling math. Takes a recipe at its native servings and returns
// the ingredients recomputed for a target serving count.

const NON_SCALABLE_UNITS = new Set([
  "to taste",
  "pinch",
  "handful",
  "packets",
  "packet",
  "small packet",
  "small packets",
  "tub",
  "small tub",
]);

export function scaleFactor(baseServings, targetServings) {
  const base = Number(baseServings);
  const target = Number(targetServings);
  if (!Number.isFinite(base) || !Number.isFinite(target) || base <= 0 || target <= 0) {
    return 1;
  }
  return target / base;
}

export function scaleQuantity(quantity, unit, factor) {
  if (typeof quantity !== "number") return quantity;
  if (NON_SCALABLE_UNITS.has(unit)) return quantity;
  const scaled = quantity * factor;
  // round to 2 decimals, but strip trailing zeros
  return Math.round(scaled * 100) / 100;
}

export function scaleIngredients(ingredients, baseServings, targetServings) {
  const factor = scaleFactor(baseServings, targetServings);
  return (ingredients || []).map((ing) => ({
    ...ing,
    quantity: scaleQuantity(ing.quantity, ing.unit, factor),
  }));
}
