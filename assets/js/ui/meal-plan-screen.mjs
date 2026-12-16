import { el, mount } from "./dom.mjs";
import { navBar } from "./nav-bar.mjs";
import { searchRecipes } from "../sim/search.mjs";
import { DAYS, DAY_LABELS, MEALS, MEAL_LABELS } from "../sim/meal-plan.mjs";

export function renderMealPlanScreen(root, { index, mealPlan, supermarket, loadRecipe },
                                      { onSelectTab, onOpenRecipe, onBuildCart }) {
  // Resolve slug → light summary from the index for the card label
  const byIdx = new Map();
  for (const r of index.recipes || []) byIdx.set(r.slug, r);

  let pickingSlot = null;   // { day, meal } when the picker is open
  let pickerQuery = "";

  const screen = el("section", { class: "screen screen-mealplan", id: "screen-mealplan" }, []);

  function slotNode(day, meal) {
    const slug = mealPlan.get(day, meal);
    const summary = slug ? byIdx.get(slug) : null;
    const base = {
      class: `mp-slot ${slug ? "mp-filled" : "mp-empty"}`,
      dataset: { day, meal, testid: `mp-slot-${day}-${meal}` },
    };
    if (!slug) {
      return el("button", {
        ...base,
        type: "button",
        "aria-label": `Add recipe for ${DAY_LABELS[day]} ${MEAL_LABELS[meal]}`,
        onClick: () => { pickingSlot = { day, meal }; render(); },
      }, [
        el("span", { class: "mp-slot-day" }, DAY_LABELS[day]),
        el("span", { class: "mp-slot-meal" }, MEAL_LABELS[meal]),
        el("span", { class: "mp-slot-add" }, "+ Add"),
      ]);
    }
    return el("div", base, [
      el("span", { class: "mp-slot-day" }, DAY_LABELS[day]),
      el("span", { class: "mp-slot-meal" }, MEAL_LABELS[meal]),
      el("button", {
        type: "button",
        class: "mp-slot-title",
        "aria-label": `Open ${summary?.title || slug}`,
        onClick: () => onOpenRecipe(slug),
      }, summary?.title || slug),
      el("button", {
        type: "button",
        class: "ghost mp-slot-remove",
        "aria-label": `Remove recipe from ${DAY_LABELS[day]} ${MEAL_LABELS[meal]}`,
        dataset: { testid: `mp-remove-${day}-${meal}` },
        onClick: () => { mealPlan.clear(day, meal); render(); },
      }, "×"),
    ]);
  }

  function pickerNode() {
    if (!pickingSlot) return null;
    const results = searchRecipes(index, pickerQuery).slice(0, 30);
    const input = el("input", {
      type: "search", autocomplete: "off",
      placeholder: "Search a recipe to assign…",
      dataset: { testid: "mp-picker-input" },
      value: pickerQuery,
      onInput: (e) => { pickerQuery = e.target.value; render(); },
    });
    const list = el("ul", { class: "mp-picker-list" },
      results.map((r) => el("li", { class: "mp-picker-item" },
        el("button", {
          type: "button", class: "mp-picker-btn",
          dataset: { slug: r.slug, testid: "mp-picker-result" },
          onClick: () => {
            mealPlan.set(pickingSlot.day, pickingSlot.meal, r.slug);
            pickingSlot = null; pickerQuery = "";
            render();
          },
        }, [
          el("img", { class: "thumb-s", src: r.thumb_url || "", alt: "", loading: "lazy" }),
          el("span", {}, r.title),
        ]))));
    const title = `${DAY_LABELS[pickingSlot.day]} · ${MEAL_LABELS[pickingSlot.meal]}`;
    return el("div", { class: "mp-picker", dataset: { testid: "mp-picker" }, role: "dialog", "aria-modal": "true" }, [
      el("div", { class: "mp-picker-head" }, [
        el("span", { class: "mp-picker-title" }, title),
        el("button", { type: "button", class: "ghost",
          dataset: { testid: "mp-picker-cancel" },
          onClick: () => { pickingSlot = null; pickerQuery = ""; render(); } }, "Cancel"),
      ]),
      input, list,
    ]);
  }

  function render() {
    const filled = mealPlan.filledCount();
    const grid = el("div", { class: "mp-grid", dataset: { testid: "mp-grid" } });
    for (const d of DAYS) {
      for (const m of MEALS) grid.append(slotNode(d, m));
    }

    screen.replaceChildren(
      el("header", { class: "app-header" }, [
        el("h1", {}, "Meal plan"),
        el("span", { class: "muted", dataset: { testid: "mp-filled-count" } },
          `${filled} / 14 slots filled`),
      ]),
      el("p", { class: "muted" }, "Pick lunch and dinner for each day of the week. Saved locally — survives refresh."),
      grid,
      el("div", { class: "mp-actions" }, [
        el("button", {
          type: "button", class: "primary", dataset: { testid: "mp-build-cart" },
          disabled: filled === 0,
          onClick: () => onBuildCart(),
        }, filled === 0 ? "Pick recipes first" : `Build shopping list (${filled})`),
        el("button", {
          type: "button", class: "ghost", dataset: { testid: "mp-reset" },
          onClick: () => {
            if (filled === 0 || confirm("Clear the whole week?")) {
              mealPlan.reset();
              render();
            }
          },
        }, "Reset week"),
      ]),
      pickerNode(),
      navBar("mealplan", { outstanding: supermarket.size(), onSelect: onSelectTab }),
    );
  }

  mount(root, screen);
  render();
}
