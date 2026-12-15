import { renderPinScreen } from "./ui/pin-screen.mjs";
import { renderSearchScreen } from "./ui/search-screen.mjs";
import { renderRecipeScreen } from "./ui/recipe-screen.mjs";
import { renderCookingScreen } from "./ui/cooking-screen.mjs";
import { renderSupermarketScreen } from "./ui/supermarket-screen.mjs";
import { createSupermarketStore } from "./sim/supermarket-state.mjs";

const root = document.getElementById("app");
const LAST_COOKED_KEY = "home_cooking:last_cooked";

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

  const state = {
    config,
    index,
    recipeCache: new Map(),
    supermarket: createSupermarketStore({ storage: window.localStorage }),
    lastCookedSlug: window.localStorage.getItem(LAST_COOKED_KEY) || null,
  };

  async function loadRecipe(slug) {
    if (state.recipeCache.has(slug)) return state.recipeCache.get(slug);
    const r = await loadJson(`data/recipes/${slug}.json`);
    state.recipeCache.set(slug, r);
    return r;
  }

  function selectTab(tab) {
    if (tab === "search") showSearch();
    else if (tab === "supermarket") showSupermarket();
    else if (tab === "cook") showCook();
  }

  function showSearch() {
    renderSearchScreen(
      root,
      { index: state.index, supermarket: state.supermarket },
      {
        onOpen: (slug) => showRecipe(slug),
        onSelectTab: selectTab,
      },
    );
  }

  async function showRecipe(slug) {
    const recipe = await loadRecipe(slug);
    renderRecipeScreen(
      root,
      { recipe, supermarket: state.supermarket },
      {
        onBack: showSearch,
        onStartCooking: (s) => showCooking(s),
        onSelectTab: selectTab,
      },
    );
  }

  async function showCooking(slug) {
    const recipe = await loadRecipe(slug);
    state.lastCookedSlug = slug;
    try { window.localStorage.setItem(LAST_COOKED_KEY, slug); } catch {}
    renderCookingScreen(
      root,
      { recipe },
      { onExit: () => showRecipe(slug), onSelectTab: selectTab },
    );
  }

  async function showSupermarket() {
    await renderSupermarketScreen(
      root,
      { store: state.supermarket, loadRecipe },
      { onSelectTab: selectTab, onOpenRecipe: (slug) => showRecipe(slug) },
    );
  }

  function showCook() {
    if (state.lastCookedSlug) return showCooking(state.lastCookedSlug);
    return showSearch();
  }

  renderPinScreen(root, { configuredPin: config.pin }, showSearch);
}

main().catch((err) => {
  root.innerHTML = `<pre class="fatal">Failed to start: ${err.message}</pre>`;
  // surface marker for the E2E so a boot failure doesn't look like a soft 404
  console.error("APP_START_FAIL", err);
});
