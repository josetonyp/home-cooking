import { renderPinScreen } from "./ui/pin-screen.mjs";
import { renderSearchScreen } from "./ui/search-screen.mjs";
import { renderRecipeScreen } from "./ui/recipe-screen.mjs";
import { renderCookingScreen } from "./ui/cooking-screen.mjs";
import { renderSupermarketScreen } from "./ui/supermarket-screen.mjs";
import { createSupermarketStore } from "./sim/supermarket-state.mjs";
import { renderMealPlanScreen } from "./ui/meal-plan-screen.mjs";
import { createMealPlanStore } from "./sim/meal-plan.mjs";

const root = document.getElementById("app");

async function loadJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
  return res.json();
}

// Hash-based routing so the browser's back button navigates between screens
// instead of exiting the app. Routes:
//   #/            → Search
//   #/supermarket → Supermarket
//   #/recipe/<slug>
//   #/cook/<slug>
// We keep PIN out of the history entirely — navigating back past the first
// unlocked route lands on Search again rather than the PIN gate, which is
// what she'd expect since the PIN persists for the session.

function parseHash() {
  const raw = (window.location.hash || "").replace(/^#/, "");
  if (!raw || raw === "/") return { name: "search" };
  if (raw === "/supermarket") return { name: "supermarket" };
  if (raw === "/mealplan") return { name: "mealplan" };
  const r = raw.match(/^\/recipe\/(.+)$/);
  if (r) return { name: "recipe", slug: decodeURIComponent(r[1]) };
  const c = raw.match(/^\/cook\/(.+)$/);
  if (c) return { name: "cook", slug: decodeURIComponent(c[1]) };
  return { name: "search" };
}

function hashFor(route) {
  if (route.name === "search") return "#/";
  if (route.name === "supermarket") return "#/supermarket";
  if (route.name === "mealplan") return "#/mealplan";
  if (route.name === "recipe") return `#/recipe/${encodeURIComponent(route.slug)}`;
  if (route.name === "cook") return `#/cook/${encodeURIComponent(route.slug)}`;
  return "#/";
}

async function main() {
  const [config, index] = await Promise.all([
    loadJson("config.json"),
    loadJson("data/index.json"),
  ]);
  document.title = config.title;

  // The PIN is client-side obfuscation on a public repo (MISSION invariant #2),
  // not real auth — so remembering a successful unlock in localStorage is
  // equivalent to remembering that she already typed a 4-digit code visible
  // in the source anyway. The stored value is the PIN itself so that changing
  // config.pin invalidates the memory (new PIN != stored) and re-prompts.
  const PIN_MEMORY_KEY = "home_cooking:pin_unlocked_with";
  const rememberedPin = (() => {
    try { return window.localStorage.getItem(PIN_MEMORY_KEY); } catch { return null; }
  })();
  const startUnlocked = rememberedPin && rememberedPin === String(config.pin);

  const state = {
    config,
    index,
    recipeCache: new Map(),
    supermarket: createSupermarketStore({ storage: window.localStorage }),
    mealPlan: createMealPlanStore({ storage: window.localStorage }),
    unlocked: !!startUnlocked,
    // Remember where she wanted to go if she was deep-linking into a recipe
    // and had to unlock first.
    pendingRoute: parseHash(),
  };

  async function loadRecipe(slug) {
    if (state.recipeCache.has(slug)) return state.recipeCache.get(slug);
    const r = await loadJson(`data/recipes/${slug}.json`);
    state.recipeCache.set(slug, r);
    return r;
  }

  function navigate(route, { replace = false } = {}) {
    const h = hashFor(route);
    if (replace) history.replaceState(route, "", h);
    else if (window.location.hash !== h) history.pushState(route, "", h);
    void renderRoute(route);
  }

  function selectTab(tab) {
    navigate({ name: tab });
  }

  async function renderRoute(route) {
    if (!state.unlocked) {
      renderPinScreen(root, { configuredPin: state.config.pin }, onUnlocked);
      return;
    }
    if (route.name === "search") {
      renderSearchScreen(
        root,
        { index: state.index, supermarket: state.supermarket },
        {
          onOpen: (slug) => navigate({ name: "recipe", slug }),
          onSelectTab: selectTab,
        },
      );
    } else if (route.name === "mealplan") {
      renderMealPlanScreen(
        root,
        { index: state.index, mealPlan: state.mealPlan, supermarket: state.supermarket, loadRecipe },
        {
          onSelectTab: selectTab,
          onOpenRecipe: (slug) => navigate({ name: "recipe", slug }),
          onBuildCart: (weekKey) => {
            const k = weekKey || state.mealPlan.nextWeekKey();
            for (const slug of state.mealPlan.uniqueSlugs(k)) {
              state.supermarket.add(slug, 4);
            }
            navigate({ name: "supermarket" });
          },
        },
      );
    } else if (route.name === "supermarket") {
      await renderSupermarketScreen(
        root,
        { store: state.supermarket, loadRecipe },
        {
          onSelectTab: selectTab,
          onOpenRecipe: (slug) => navigate({ name: "recipe", slug }),
        },
      );
    } else if (route.name === "recipe") {
      const recipe = await loadRecipe(route.slug).catch(() => null);
      if (!recipe) return navigate({ name: "search" }, { replace: true });
      renderRecipeScreen(
        root,
        { recipe, supermarket: state.supermarket, mealPlan: state.mealPlan },
        {
          onBack: () => history.back(),
          onStartCooking: (s) => navigate({ name: "cook", slug: s }),
          onSelectTab: selectTab,
        },
      );
    } else if (route.name === "cook") {
      const recipe = await loadRecipe(route.slug).catch(() => null);
      if (!recipe) return navigate({ name: "search" }, { replace: true });
      renderCookingScreen(
        root,
        { recipe },
        {
          onExit: () => history.back(),
          onSelectTab: selectTab,
        },
      );
    }
  }

  function onUnlocked() {
    state.unlocked = true;
    try { window.localStorage.setItem(PIN_MEMORY_KEY, String(state.config.pin)); } catch {}
    // After unlock, either honour the deep link in the URL or default to Search.
    const target = state.pendingRoute || { name: "search" };
    navigate(target, { replace: true });
  }

  window.addEventListener("popstate", (ev) => {
    const route = ev.state && ev.state.name ? ev.state : parseHash();
    void renderRoute(route);
  });

  // Normalise URL on first boot so the user is on a known route.
  const initialRoute = parseHash();
  history.replaceState(initialRoute, "", hashFor(initialRoute));

  if (state.unlocked) {
    // Already-authenticated session — go straight to the requested route.
    void renderRoute(initialRoute);
  } else {
    renderPinScreen(root, { configuredPin: state.config.pin }, onUnlocked);
  }
}

main().catch((err) => {
  root.innerHTML = `<pre class="fatal">Failed to start: ${err.message}</pre>`;
  // surface marker for the E2E so a boot failure doesn't look like a soft 404
  console.error("APP_START_FAIL", err);
});
