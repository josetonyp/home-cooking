import { el, mount } from "./dom.mjs";
import { scaleIngredients } from "../sim/scaling.mjs";
import { navBar } from "./nav-bar.mjs";
import { DAYS, DAY_LABELS_ES, MEALS, MEAL_LABELS_ES, slotDate } from "../sim/meal-plan.mjs";

function formatQuantity(qty) {
  if (typeof qty !== "number") return qty;
  if (Math.abs(qty - Math.round(qty)) < 0.001) return String(Math.round(qty));
  return qty.toFixed(2).replace(/\.?0+$/, "");
}

function shortDate(d) {
  return `${d.getDate()} ${["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"][d.getMonth()]}`;
}

export function renderRecipeScreen(
  root,
  { recipe, supermarket, mealPlan },
  { onBack, onStartCooking, onSelectTab },
  viewState,
) {
  const baseServings = recipe.servings || 4;
  // View-state has to survive rerender() — this function re-executes top-to-bottom on
  // every refresh. Without a persisted holder, planPickerOpen snaps back to false on
  // the very next tick, so the picker never actually opens. Pass the same object by
  // reference through rerender to keep transient UI state alive.
  const vs = viewState || {};
  if (vs.currentServings == null) vs.currentServings = baseServings;
  if (vs.planPickerOpen == null) vs.planPickerOpen = false;
  if (vs.planPickerMeal == null) vs.planPickerMeal = "lunch";
  if (vs.cartNoticeOpen == null) vs.cartNoticeOpen = false;

  // --- ingredients render ---
  const servingsLabel = el("span", { id: "servings-value", class: "servings-value" }, String(vs.currentServings));
  const ingredientsList = el("ul", { class: "ingredients", id: "ingredients-list" });

  function renderIngredients() {
    const scaled = scaleIngredients(recipe.ingredients, baseServings, vs.currentServings);
    ingredientsList.replaceChildren(
      ...scaled.map((i) =>
        el("li", { dataset: { ingredient: i.name, testid: "ingredient" } }, [
          el("span", { class: "ing-qty", dataset: { testid: "ingredient-qty" } },
             typeof i.quantity === "number"
               ? `${formatQuantity(i.quantity)} ${i.unit || ""}`.trim()
               : String(i.quantity)),
          " ",
          el("span", { class: "ing-name" }, i.name),
          i.preparation ? el("span", { class: "muted" }, ` — ${i.preparation}`) : null,
        ])));
  }

  const minus = el("button", {
    type: "button", class: "servings-btn", id: "servings-minus", "aria-label": "Fewer servings",
    onClick: () => { if (vs.currentServings > 1) { vs.currentServings -= 1; servingsLabel.textContent = String(vs.currentServings); renderIngredients(); } },
  }, "−");
  const plus = el("button", {
    type: "button", class: "servings-btn", id: "servings-plus", "aria-label": "More servings",
    onClick: () => { if (vs.currentServings < 12) { vs.currentServings += 1; servingsLabel.textContent = String(vs.currentServings); renderIngredients(); } },
  }, "+");

  // --- icon-bar: cart, pot, calendar ---
  const inCart = supermarket && supermarket.has(recipe.slug);

  function iconBtn({ label, testid, children, onClick, active, id }) {
    return el("button", {
      type: "button",
      id,
      class: `icon-btn ${active ? "icon-btn-active" : ""}`,
      "aria-label": label,
      "aria-pressed": active ? "true" : "false",
      title: label,
      dataset: { testid },
      onClick,
    }, children);
  }

  // Sidebar sits below the recipe body on mobile, so anything opened from the
  // icon bar lands off-screen and the tap looks like a no-op without this.
  function scrollToTestid(testid, block = "nearest") {
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-testid="${testid}"]`)
        ?.scrollIntoView({ behavior: "smooth", block });
    });
  }

  // Inline-SVG icon — createElement("svg") would make a plain HTMLElement
  // without the SVG namespace, so the path never renders. innerHTML lets
  // the browser's parser pick up the SVG namespace correctly.
  const svgIcon = (pathD, vb = "0 0 24 24") => el("span", {
    class: "icon-glyph", "aria-hidden": "true",
    innerHTML: `<svg width="22" height="22" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${pathD}"/></svg>`,
  });

  const ICON_CART = "M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 8H6.5M10 21a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm10 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0z";
  const ICON_POT  = "M3 10h18M4 10v7a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-7M8 6V3M12 6V2M16 6V3";
  const ICON_CAL  = "M3 7h18M6 3v4M18 3v4M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM8 13h2v2H8zm6 0h2v2h-2z";

  const cartBtn = iconBtn({
    label: inCart ? "Quitar del Supermercado" : "Añadir al Supermercado",
    testid: "add-to-supermarket", id: "add-to-supermarket",
    active: inCart, children: svgIcon(ICON_CART),
    onClick: () => {
      if (!supermarket) return;
      if (supermarket.has(recipe.slug)) {
        supermarket.remove(recipe.slug);
        vs.cartNoticeOpen = false;
      } else {
        supermarket.add(recipe.slug, vs.currentServings);
        vs.cartNoticeOpen = true;
        vs.planPickerOpen = false;
      }
      rerender();
      if (vs.cartNoticeOpen) scrollToTestid("cart-added-inline");
    },
  });

  const cookBtn = iconBtn({
    label: "Empezar a cocinar",
    testid: "start-cooking-icon", id: "start-cooking",
    children: svgIcon(ICON_POT),
    onClick: () => onStartCooking(recipe.slug),
  });

  const planBtn = iconBtn({
    label: "Añadir al plan de la semana",
    testid: "add-to-plan", id: "add-to-plan",
    active: vs.planPickerOpen,
    children: svgIcon(ICON_CAL),
    onClick: () => {
      vs.planPickerOpen = !vs.planPickerOpen;
      if (vs.planPickerOpen) vs.cartNoticeOpen = false;
      rerender();
      if (vs.planPickerOpen) scrollToTestid("plan-pick-inline", "start");
    },
  });

  function cartNotice() {
    if (!vs.cartNoticeOpen || !supermarket || !supermarket.has(recipe.slug)) return null;
    const servings = supermarket.list()[recipe.slug].servings;
    return el("div", { class: "cart-added-inline", role: "status", dataset: { testid: "cart-added-inline" } }, [
      el("p", { class: "cart-added-text" }, `✓ Añadida a la compra · ${servings} raciones`),
      el("button", {
        type: "button", class: "secondary",
        dataset: { testid: "cart-go-to-list" },
        onClick: () => (onSelectTab || (() => {}))("supermarket"),
      }, "Ver lista de la compra →"),
    ]);
  }

  const iconBar = el("div", { class: "action-icons", dataset: { testid: "action-icons" } }, [
    cartBtn, cookBtn, mealPlan ? planBtn : null,
  ]);

  // --- "ya está en plan" chips (both editable weeks) ---
  function plannedChips() {
    if (!mealPlan) return null;
    const hits = [];
    for (const wk of mealPlan.editableWeekKeys()) {
      for (const d of DAYS) for (const m of MEALS) {
        if (mealPlan.get(wk, d, m) === recipe.slug) {
          const dt = slotDate(wk, d);
          hits.push({ wk, d, m, label: `${DAY_LABELS_ES[d]} ${shortDate(dt)} · ${MEAL_LABELS_ES[m]}` });
        }
      }
    }
    return el("div", { class: "plan-already", dataset: { testid: "plan-already" } }, [
      el("div", { class: "plan-already-head" }, "Ya en el plan"),
      hits.length === 0
        ? el("p", { class: "muted" }, "Sin asignar todavía.")
        : el("ul", { class: "plan-chips" }, hits.map((h) =>
            el("li", { class: "plan-chip", dataset: { testid: "plan-already-chip" } }, [
              el("span", {}, h.label),
              el("button", {
                type: "button", class: "ghost plan-chip-remove",
                "aria-label": `Quitar de ${h.label}`,
                dataset: { testid: `plan-remove-${h.wk}-${h.d}-${h.m}` },
                onClick: () => { mealPlan.clear(h.wk, h.d, h.m); rerender(); },
              }, "×"),
            ]))),
    ]);
  }

  // --- plan picker: meal toggle + day list ---
  function planPicker() {
    if (!vs.planPickerOpen || !mealPlan) return null;

    const mealToggle = el("div", { class: "seg-toggle", role: "radiogroup", dataset: { testid: "plan-pick-meal" } },
      MEALS.map((m) => el("button", {
        type: "button", class: `seg-opt ${vs.planPickerMeal === m ? "seg-opt-active" : ""}`,
        role: "radio", "aria-checked": vs.planPickerMeal === m ? "true" : "false",
        dataset: { testid: `plan-pick-meal-${m}` },
        onClick: () => { vs.planPickerMeal = m; rerender(); },
      }, MEAL_LABELS_ES[m])));

    // Build the list of editable (week, day) pairs in chronological order
    const options = [];
    for (const wk of mealPlan.editableWeekKeys()) {
      for (const d of DAYS) {
        if (!mealPlan.canEdit(wk, d)) continue;
        const dt = slotDate(wk, d);
        const already = mealPlan.get(wk, d, vs.planPickerMeal);
        options.push({ wk, d, dt, already });
      }
    }

    const dayList = el("ul", { class: "day-pick-list", dataset: { testid: "plan-pick-days" } },
      options.map(({ wk, d, dt, already }) => el("li", { class: "day-pick-item" },
        el("button", {
          type: "button",
          class: `day-pick-btn ${already === recipe.slug ? "day-pick-mine" : ""}`,
          disabled: already && already !== recipe.slug,
          dataset: { testid: `plan-pick-day-${wk}-${d}` },
          onClick: () => {
            mealPlan.set(wk, d, vs.planPickerMeal, recipe.slug);
            vs.planPickerOpen = false;
            rerender();
          },
        }, [
          el("span", { class: "dpb-day" }, DAY_LABELS_ES[d]),
          el("span", { class: "dpb-date" }, shortDate(dt)),
          already === recipe.slug ? el("span", { class: "dpb-tag" }, "ya aquí")
            : already ? el("span", { class: "dpb-tag muted" }, "ocupado")
            : el("span", { class: "dpb-tag muted" }, "libre"),
        ])))
    );

    return el("div", { class: "plan-pick-inline", dataset: { testid: "plan-pick-inline" } }, [
      el("div", { class: "plan-pick-head" }, [
        el("span", { class: "muted" }, "Elige comida o cena, luego el día:"),
        mealToggle,
      ]),
      dayList,
    ]);
  }

  // --- sidebar (right) at wide screens, inline (below hero) on mobile ---
  function sidebar() {
    return el("aside", { class: "recipe-aside", dataset: { testid: "recipe-aside" } }, [
      el("div", { class: "servings-control" }, [
        el("span", { class: "muted" }, "Raciones"), minus, servingsLabel, plus,
      ]),
      iconBar,
      cartNotice(),
      planPicker(),
      plannedChips(),
    ]);
  }

  const backBtn = el("button",
    { type: "button", class: "ghost", id: "back-to-search", onClick: onBack }, "← Search");

  const outstanding = supermarket ? supermarket.size() : 0;

  const screen = el("section", { class: "screen screen-recipe", id: "screen-recipe" }, [
    backBtn,
    el("div", { class: "recipe-main" }, [
      el("img", { class: "hero", src: (recipe.image && recipe.image.url) || "", alt: "", loading: "lazy" }),
      el("h1", { class: "recipe-title" }, recipe.title),
      recipe.description ? el("p", { class: "recipe-desc" }, recipe.description) : null,
      el("h2", {}, "Ingredientes"),
      ingredientsList,
      recipe.needs_review
        ? el("p", { class: "needs-review" }, "Esta receta está marcada para revisión — ver notas en el JSON de origen.")
        : null,
    ]),
    sidebar(),
    navBar("search", { outstanding, onSelect: onSelectTab || (() => {}) }),
  ]);

  function rerender() { renderRecipeScreen(root, { recipe, supermarket, mealPlan }, { onBack, onStartCooking, onSelectTab }, vs); }

  mount(root, screen);
  renderIngredients();
}
