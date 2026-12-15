// Pure search over the index. Imports nothing; takes an index + a query string
// and returns matching recipe entries, ranked by how many terms matched title
// vs. ingredient_names.

export function tokenize(query) {
  return String(query || "")
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
}

export function scoreRecipe(entry, terms) {
  const title = (entry.title || "").toLowerCase();
  const origTitle = (entry.original_title || "").toLowerCase();
  const ingredients = (entry.ingredient_names || []).map((i) => i.toLowerCase());
  const tags = (entry.tags || []).map((t) => t.toLowerCase());

  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 3;
    if (origTitle.includes(term)) score += 2;
    if (tags.some((t) => t.includes(term))) score += 2;
    if (ingredients.some((i) => i.includes(term))) score += 1;
  }
  return score;
}

export function searchRecipes(index, query) {
  const terms = tokenize(query);
  const recipes = (index && index.recipes) || [];
  if (terms.length === 0) {
    return [...recipes];
  }
  const scored = recipes
    .map((r) => ({ recipe: r, score: scoreRecipe(r, terms) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.map((s) => s.recipe);
}
