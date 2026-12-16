import { el, mount } from "./dom.mjs";
import { scaleIngredients } from "../sim/scaling.mjs";
import { aggregateShoppingList, countOutstanding } from "../sim/aggregation.mjs";
import { AISLE_LABEL } from "../sim/aisles.mjs";
import { navBar } from "./nav-bar.mjs";

function formatQty(q) {
  if (typeof q !== "number") return "";
  if (Math.abs(q - Math.round(q)) < 0.001) return String(Math.round(q));
  return q.toFixed(2).replace(/\.?0+$/, "");
}

export async function renderSupermarketScreen(root, { store, loadRecipe }, { onSelectTab, onOpenRecipe }) {
  // Resolve each recipe in the list, scale to the servings the shopper chose.
  const entries = store.list();
  const slugs = Object.keys(entries);
  const scaled = [];
  for (const slug of slugs) {
    try {
      const recipe = await loadRecipe(slug);
      const serv = entries[slug].servings || recipe.servings || 4;
      scaled.push({
        ...recipe,
        servings: serv,
        ingredients: scaleIngredients(recipe.ingredients, recipe.servings || 4, serv),
      });
    } catch {
      // A slug whose recipe JSON cannot load is skipped loudly on screen.
      scaled.push({ slug, title: slug, _loadError: true, ingredients: [] });
    }
  }

  const hideStaples = store.hideStaples();
  const groups = aggregateShoppingList(scaled, {
    hidePantryStaples: hideStaples,
    checkedKeys: store.checkedKeys(),
  });
  const outstanding = countOutstanding(groups);

  // --- header: recipes in the list, with per-recipe servings control
  const recipeChips = scaled.length
    ? el("ul", { class: "sm-recipes", id: "sm-recipes" },
        scaled.map((r) =>
          el("li", { class: "sm-recipe", dataset: { slug: r.slug, testid: "sm-recipe" } }, [
            el("button",
              { type: "button", class: "sm-recipe-title", onClick: () => onOpenRecipe(r.slug) },
              r._loadError ? `${r.slug} (load error)` : r.title),
            el("div", { class: "sm-recipe-serv" }, [
              el("button", {
                type: "button", class: "servings-btn", "aria-label": `Fewer servings for ${r.title}`,
                onClick: () => {
                  const cur = Math.max(1, (entries[r.slug]?.servings || 4) - 1);
                  store.setServings(r.slug, cur);
                  rerender();
                },
              }, "−"),
              el("span", { class: "sm-serv-value", dataset: { testid: "sm-serv-value" } }, String(r.servings)),
              el("button", {
                type: "button", class: "servings-btn", "aria-label": `More servings for ${r.title}`,
                onClick: () => {
                  const cur = Math.min(12, (entries[r.slug]?.servings || 4) + 1);
                  store.setServings(r.slug, cur);
                  rerender();
                },
              }, "+"),
              el("button", {
                type: "button", class: "sm-remove ghost", dataset: { testid: "sm-remove" },
                "aria-label": `Remove ${r.title}`,
                onClick: () => { store.remove(r.slug); rerender(); },
              }, "×"),
            ]),
          ]),
        ))
    : el("p", { class: "muted sm-empty", dataset: { testid: "sm-empty" } },
         "No recipes in the list yet. Open a recipe and tap “Add to Supermarket”.");

  // --- aisle groups
  function renderItem(item) {
    const qty = item.quantity != null ? `${formatQty(item.quantity)} ${item.unit || ""}`.trim() : item.unit || "";
    return el("li", {
      class: `sm-item ${item.checked ? "sm-checked" : ""}`,
      dataset: { ingkey: item.key, aisle: item.aisle, testid: "sm-item" },
    }, [
      el("label", { class: "sm-item-label" }, [
        el("input", {
          type: "checkbox",
          class: "sm-check",
          checked: item.checked,
          dataset: { testid: "sm-check" },
          onChange: () => { store.toggleCheck(item.key); rerender(); },
        }),
        el("span", { class: "sm-item-qty", dataset: { testid: "sm-item-qty" } }, qty),
        el("span", { class: "sm-item-name", dataset: { testid: "sm-item-name" } }, item.name),
        item.pantry_staple ? el("span", { class: "sm-chip-staple" }, "pantry") : null,
        item.optional ? el("span", { class: "sm-chip-optional" }, "optional") : null,
        item.sources.length > 1
          ? el("span", { class: "sm-chip-sources", title: item.sources.map(s => s.title).join("\n") },
               `×${item.sources.length}`)
          : null,
      ]),
    ]);
  }

  const groupsList = groups.length
    ? el("div", { class: "sm-groups", dataset: { testid: "sm-groups" } },
        groups.map((g) =>
          el("section", { class: "sm-group", dataset: { aisle: g.aisle } }, [
            el("h3", { class: "sm-group-heading" }, AISLE_LABEL[g.aisle] || g.aisle),
            el("ul", { class: "sm-items" }, g.items.map(renderItem)),
          ])))
    : el("p", { class: "muted" }, scaled.length ? "Everything is pantry already — toggle off “Hide pantry staples” to see those." : "");

  // --- global servings control: applies the same count to every recipe
  // in the list in one tap. Per-recipe +/- still works for fine-tuning.
  const globalServings = el("div", {
    class: "sm-global-servings", dataset: { testid: "sm-global-servings" },
  }, [
    el("span", { class: "muted" }, "Servings for all"),
    el("button", {
      type: "button", class: "servings-btn",
      dataset: { testid: "sm-global-minus" },
      "aria-label": "Fewer servings for every recipe",
      onClick: () => {
        for (const slug of Object.keys(entries)) {
          const cur = Math.max(1, (entries[slug]?.servings || 4) - 1);
          store.setServings(slug, cur);
        }
        rerender();
      },
    }, "−"),
    el("span", { class: "sm-global-value", dataset: { testid: "sm-global-value" } },
       scaled.length ? String(Math.round(
         scaled.reduce((s, r) => s + (r.servings || 4), 0) / scaled.length)) : "—"),
    el("button", {
      type: "button", class: "servings-btn",
      dataset: { testid: "sm-global-plus" },
      "aria-label": "More servings for every recipe",
      onClick: () => {
        for (const slug of Object.keys(entries)) {
          const cur = Math.min(12, (entries[slug]?.servings || 4) + 1);
          store.setServings(slug, cur);
        }
        rerender();
      },
    }, "+"),
  ]);

  // --- actions
  const hideToggle = el("label", { class: "sm-toggle" }, [
    el("input", {
      type: "checkbox", id: "sm-hide-staples", checked: hideStaples,
      dataset: { testid: "sm-hide-staples" },
      onChange: (e) => { store.setHideStaples(e.target.checked); rerender(); },
    }),
    el("span", {}, "Hide pantry staples"),
  ]);

  const actions = el("div", { class: "sm-actions" }, [
    hideToggle,
    el("button", {
      type: "button", class: "ghost", id: "sm-clear-checked", dataset: { testid: "sm-clear-checked" },
      onClick: () => { store.clearChecked(); rerender(); },
    }, "Clear checked"),
    el("button", {
      type: "button", class: "ghost", id: "sm-clear-list", dataset: { testid: "sm-clear-list" },
      onClick: () => {
        if (store.size() > 0 && confirm("Remove every recipe from the shopping list?")) {
          store.clearList(); rerender();
        }
      },
    }, "Clear list"),
  ]);

  const summary = el("p", { class: "muted sm-summary", dataset: { testid: "sm-summary" } },
    `${outstanding} item${outstanding === 1 ? "" : "s"} to buy`);

  const screen = el("section", { class: "screen screen-supermarket", id: "screen-supermarket" }, [
    el("header", { class: "app-header" }, [
      el("h1", {}, "Supermarket"),
      summary,
    ]),
    recipeChips,
    scaled.length ? globalServings : null,
    actions,
    groupsList,
    navBar("supermarket", { outstanding, onSelect: onSelectTab }),
  ]);

  mount(root, screen);

  // The whole screen re-renders on any state change. This is fine at this size
  // (dozens of items); if the list grows to hundreds we'd want finer-grained
  // updates, but a shopping list that big has a different problem.
  function rerender() {
    renderSupermarketScreen(root, { store, loadRecipe }, { onSelectTab, onOpenRecipe });
  }
}
