// Composable search + filters. Pure — the UI drives queries and filter
// sets through here, no DOM.

import { searchRecipes } from "./search.mjs";

export function filterRecipes(index, { query = "", diets = [], cuisines = [] } = {}) {
  const dietSet = new Set((diets || []).map((d) => String(d).toLowerCase()));
  const cuisineSet = new Set((cuisines || []).map((c) => String(c).toLowerCase()));

  const matches = (r) => {
    if (dietSet.size > 0 && !dietSet.has(String(r.diet || "").toLowerCase())) return false;
    if (cuisineSet.size > 0 && !cuisineSet.has(String(r.cuisine || "").toLowerCase())) return false;
    return true;
  };

  if (!query) {
    // Preserve current index order when there is no text query.
    return (index?.recipes || []).filter(matches);
  }
  return searchRecipes(index, query).filter(matches);
}

// Count recipes per facet value for the current search query + the OTHER
// filter set. Used to label chips with live counts so empty filters don't
// silently hide every recipe.
export function facetCounts(index, { query = "", diets = [], cuisines = [] } = {}) {
  const baseWithoutDiet    = filterRecipes(index, { query, diets: [],   cuisines });
  const baseWithoutCuisine = filterRecipes(index, { query, diets,       cuisines: [] });

  const byDiet = new Map();
  for (const r of baseWithoutDiet) {
    const k = String(r.diet || "unknown").toLowerCase();
    byDiet.set(k, (byDiet.get(k) || 0) + 1);
  }

  const byCuisine = new Map();
  for (const r of baseWithoutCuisine) {
    const k = String(r.cuisine || "Other");
    byCuisine.set(k, (byCuisine.get(k) || 0) + 1);
  }

  return { byDiet, byCuisine };
}

// Collect every cuisine present in the index, sorted by frequency desc
// then alphabetically, so the UI can decide how many chips to show.
export function cuisinesByFrequency(index) {
  const counts = new Map();
  for (const r of index?.recipes || []) {
    const c = String(r.cuisine || "Other");
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}
