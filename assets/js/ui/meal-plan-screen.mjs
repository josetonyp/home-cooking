import { el, mount } from "./dom.mjs";
import { navBar } from "./nav-bar.mjs";
import { searchRecipes } from "../sim/search.mjs";
import { DAYS, DAY_LABELS_ES, MEALS, MEAL_LABELS_ES, slotDate } from "../sim/meal-plan.mjs";

function shortDate(d) {
  return `${d.getDate()} ${["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"][d.getMonth()]}`;
}

export function renderMealPlanScreen(root, { index, mealPlan, supermarket },
                                      { onSelectTab, onOpenRecipe, onBuildCart }) {
  const byIdx = new Map();
  for (const r of index.recipes || []) byIdx.set(r.slug, r);

  let pickingSlot = null;     // { weekKey, day, meal }
  let pickerQuery = "";

  const screen = el("section", { class: "screen screen-mealplan", id: "screen-mealplan" }, []);

  // Render one slot row inside a day card. Keeps the two meals visually paired
  // so the eye reads a whole day at once rather than a flat list of 14 chips.
  function slotRow(weekKey, day, meal) {
    const slug = mealPlan.get(weekKey, day, meal);
    const editable = mealPlan.canEdit(weekKey, day);
    const summary = slug ? byIdx.get(slug) : null;
    const base = {
      class: `mp-slot ${slug ? "mp-filled" : "mp-empty"} ${editable ? "" : "mp-locked"}`,
      dataset: { week: weekKey, day, meal, testid: `mp-slot-${weekKey}-${day}-${meal}` },
    };
    const mealLabel = el("span", { class: "mp-slot-meal" }, MEAL_LABELS_ES[meal]);

    if (!slug) {
      if (!editable) {
        return el("div", base, [mealLabel, el("span", { class: "mp-slot-lock" }, "—")]);
      }
      return el("button", {
        ...base, type: "button",
        "aria-label": `Añadir receta — ${DAY_LABELS_ES[day]} ${MEAL_LABELS_ES[meal]}`,
        onClick: () => { pickingSlot = { weekKey, day, meal }; render(); },
      }, [mealLabel, el("span", { class: "mp-slot-add" }, "+ Añadir")]);
    }

    const children = [
      mealLabel,
      el("button", {
        type: "button", class: "mp-slot-title",
        "aria-label": `Abrir ${summary?.title || slug}`,
        onClick: () => onOpenRecipe(slug),
      }, summary?.title || slug),
    ];
    if (editable) {
      children.push(el("button", {
        type: "button", class: "ghost mp-slot-remove",
        "aria-label": "Quitar receta",
        onClick: () => { mealPlan.clear(weekKey, day, meal); render(); },
      }, "×"));
    } else {
      children.push(el("span", { class: "mp-slot-lock", title: "Día pasado" }, "🔒"));
    }
    return el("div", base, children);
  }

  // One card = one day (header + lunch row + dinner row). Previous layout used
  // one card per slot, which doubled the vertical stack and hid the day structure.
  function dayCard(weekKey, day) {
    const dt = slotDate(weekKey, day);
    const editable = mealPlan.canEdit(weekKey, day);
    return el("article", {
      class: `mp-day ${editable ? "" : "mp-day-locked"}`,
      dataset: { week: weekKey, day, testid: `mp-day-${weekKey}-${day}` },
    }, [
      el("header", { class: "mp-day-head" }, [
        el("span", { class: "mp-day-name" }, DAY_LABELS_ES[day]),
        el("span", { class: "mp-day-date muted" }, shortDate(dt)),
      ]),
      ...MEALS.map((m) => slotRow(weekKey, day, m)),
    ]);
  }

  function weekBlock(weekKey) {
    const grid = el("div", { class: "mp-week-grid", dataset: { week: weekKey, testid: `mp-grid-${weekKey}` } },
      DAYS.map((d) => dayCard(weekKey, d)));
    const filled = mealPlan.filledCount(weekKey);
    return el("section", { class: "mp-week", dataset: { week: weekKey } }, [
      el("h2", { class: "mp-week-title" }, mealPlan.weekLabel(weekKey)),
      el("p", { class: "muted mp-week-count" }, `${filled} / 14 recetas asignadas`),
      grid,
      el("div", { class: "mp-actions" }, [
        el("button", {
          type: "button", class: "primary",
          dataset: { testid: `mp-build-cart-${weekKey}` },
          disabled: filled === 0,
          onClick: () => onBuildCart(weekKey),
        }, filled === 0 ? "Elige recetas primero" : `Añadir todo a la compra (${filled})`),
        el("button", {
          type: "button", class: "ghost",
          dataset: { testid: `mp-reset-${weekKey}` },
          onClick: () => {
            if (filled === 0 || confirm("¿Vaciar los días editables de esta semana?")) {
              mealPlan.resetWeek(weekKey);
              render();
            }
          },
        }, "Vaciar días editables"),
      ]),
    ]);
  }

  function pickerNode() {
    if (!pickingSlot) return null;
    const results = searchRecipes(index, pickerQuery).slice(0, 30);
    const input = el("input", {
      type: "search", autocomplete: "off",
      placeholder: "Busca una receta para asignar…",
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
            mealPlan.set(pickingSlot.weekKey, pickingSlot.day, pickingSlot.meal, r.slug);
            pickingSlot = null; pickerQuery = "";
            render();
          },
        }, [
          el("img", { class: "thumb-s", src: r.thumb_url || "", alt: "", loading: "lazy" }),
          el("span", {}, r.title),
        ]))));
    const title = `${mealPlan.weekLabel(pickingSlot.weekKey)} · ${DAY_LABELS_ES[pickingSlot.day]} ${MEAL_LABELS_ES[pickingSlot.meal]}`;
    return el("div", { class: "mp-picker", dataset: { testid: "mp-picker" }, role: "dialog", "aria-modal": "true" }, [
      el("div", { class: "mp-picker-head" }, [
        el("span", { class: "mp-picker-title" }, title),
        el("button", { type: "button", class: "ghost",
          dataset: { testid: "mp-picker-cancel" },
          onClick: () => { pickingSlot = null; pickerQuery = ""; render(); } }, "Cancelar"),
      ]),
      input, list,
    ]);
  }

  function render() {
    const outstanding = supermarket.size();
    const weeks = mealPlan.editableWeekKeys();
    screen.replaceChildren(
      el("header", { class: "app-header" }, [el("h1", {}, "Plan mensual")]),
      el("p", { class: "muted" }, "Cuatro semanas por delante. Los días pasados quedan bloqueados. El botón de cada semana añade sus recetas a la lista de la compra."),
      ...weeks.map(weekBlock),
      pickerNode(),
      navBar("mealplan", { outstanding, onSelect: onSelectTab }),
    );
  }

  mount(root, screen);
  render();
}
