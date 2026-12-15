import { renderPinScreen } from "./ui/pin-screen.mjs";
import { renderSearchScreen } from "./ui/search-screen.mjs";
import { renderRecipeScreen } from "./ui/recipe-screen.mjs";
import { renderCookingScreen } from "./ui/cooking-screen.mjs";

const root = document.getElementById("app");

async function loadJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
  return res.json();
}

async function main() {
  const [config, index] = await Promise.all([
    loadJson("config.json"),
    loadJson("data/index.json"),
  ]);
  document.title = config.title;

  const state = { config, index, recipeCache: new Map() };

  async function loadRecipe(slug) {
    if (state.recipeCache.has(slug)) return state.recipeCache.get(slug);
    const r = await loadJson(`data/recipes/${slug}.json`);
    state.recipeCache.set(slug, r);
    return r;
  }

  function showSearch() {
    renderSearchScreen(root, { index: state.index }, (slug) => showRecipe(slug));
  }

  async function showRecipe(slug) {
    const recipe = await loadRecipe(slug);
    renderRecipeScreen(root, { recipe }, {
      onBack: showSearch,
      onStartCooking: (s) => showCooking(s),
    });
  }

  async function showCooking(slug) {
    const recipe = await loadRecipe(slug);
    renderCookingScreen(root, { recipe }, { onExit: () => showRecipe(slug) });
  }

  renderPinScreen(root, { configuredPin: config.pin }, showSearch);
}

main().catch((err) => {
  root.innerHTML = `<pre class="fatal">Failed to start: ${err.message}</pre>`;
  // surface marker for the E2E so a boot failure doesn't look like a soft 404
  console.error("APP_START_FAIL", err);
});
