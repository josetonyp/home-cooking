import { el, mount } from "./dom.mjs";
import { filterRecipes, facetCounts, cuisinesByFrequency } from "../sim/filters.mjs";
import { DIET_LABELS, DIET_ORDER } from "../sim/diet.mjs";
import { pageSizeFor, totalPages, clampPage, sliceForPage } from "../sim/pagination.mjs";
import { navBar } from "./nav-bar.mjs";

const CUISINE_CHIP_LIMIT = 8;   // shown as chips; rest live under "More…"

export function renderSearchScreen(root, { index, supermarket }, { onOpen, onSelectTab }) {
  let selectMode = false;
  const selected = new Set();
  const dietSet = new Set();       // multi-select across meat/fish/vegetarian/vegan
  const cuisineSet = new Set();    // multi-select across cuisines
  let showAllCuisines = false;
  let query = "";
  let page = 0;
  let pageSize = pageSizeFor(typeof window !== "undefined" ? window.innerWidth : 0);

  const input = el("input", {
    type: "search",
    id: "search-input",
    placeholder: "Search by recipe or ingredient…",
    autocomplete: "off",
  });

  const list = el("ul", { class: "recipe-list", id: "recipe-list" });
  const pager = el("nav", { class: "pager", dataset: { testid: "pager" }, hidden: true });
  const dietRow = el("div", { class: "chip-row", dataset: { testid: "diet-chips" } });
  const cuisineRow = el("div", { class: "chip-row", dataset: { testid: "cuisine-chips" } });
  const resultsSummary = el("p", { class: "muted results-summary", dataset: { testid: "results-summary" } }, "");

  // Top-right cart icon: carries the current count of recipes in the
  // Supermarket list AND doubles as the Select-mode toggle. Tapping it enters
  // multi-select mode; a second tap (now the icon is in its 'active' state)
  // cancels and clears the current selection without adding anything.
  const cartIcon = el("span", { class: "cart-icon", "aria-hidden": "true" }, "🛒");
  const cartCount = el("span", {
    class: "cart-count",
    dataset: { testid: "cart-count" },
  }, String(supermarket.size()));
  const selectToggle = el("button", {
    type: "button",
    class: "cart-toggle",
    id: "select-toggle",
    dataset: { testid: "select-toggle" },
    "aria-label": "Select recipes to add to Supermarket",
    "aria-pressed": "false",
    onClick: () => {
      selectMode = !selectMode;
      selected.clear();
      refresh();
    },
  }, [cartIcon, cartCount]);

  const addBatchBtn = el("button", {
    type: "button",
    class: "primary sticky-cta",
    id: "add-selected-to-supermarket",
    dataset: { testid: "add-batch" },
    onClick: () => {
      for (const slug of selected) supermarket.add(slug, 4);
      selectMode = false;
      selected.clear();
      refresh();
    },
  }, "Add 0 to Supermarket");

  function updateBatchBtn() {
    addBatchBtn.textContent = `Add ${selected.size} to Supermarket`;
    addBatchBtn.disabled = selected.size === 0;
  }

  function filteredResults() {
    return filterRecipes(index, {
      query,
      diets: [...dietSet],
      cuisines: [...cuisineSet],
    });
  }

  function chipButton({ key, label, count, active, kind, onToggle }) {
    return el(
      "button",
      {
        type: "button",
        class: `chip ${active ? "chip-active" : ""}`,
        dataset: { chip: key, kind, testid: `chip-${kind}-${key}` },
        "aria-pressed": active ? "true" : "false",
        onClick: () => { onToggle(); page = 0; refresh(); },
      },
      [
        el("span", { class: "chip-label" }, label),
        count != null
          ? el("span", { class: "chip-count" }, String(count))
          : null,
      ],
    );
  }

  function renderDietChips(counts) {
    dietRow.replaceChildren(
      ...DIET_ORDER.map((key) =>
        chipButton({
          key,
          label: DIET_LABELS[key],
          count: counts.get(key) || 0,
          active: dietSet.has(key),
          kind: "diet",
          onToggle: () => {
            if (dietSet.has(key)) dietSet.delete(key);
            else dietSet.add(key);
          },
        }),
      ),
    );
  }

  function renderCuisineChips(counts) {
    const all = cuisinesByFrequency(index);
    const visible = showAllCuisines ? all : all.slice(0, CUISINE_CHIP_LIMIT);
    const hidden = all.length - visible.length;

    const chips = visible.map(({ name }) =>
      chipButton({
        key: name.toLowerCase(),
        label: name,
        count: counts.get(name) || 0,
        active: cuisineSet.has(name.toLowerCase()),
        kind: "cuisine",
        onToggle: () => {
          const k = name.toLowerCase();
          if (cuisineSet.has(k)) cuisineSet.delete(k);
          else cuisineSet.add(k);
        },
      }),
    );

    if (hidden > 0) {
      chips.push(el("button", {
        type: "button",
        class: "chip chip-more",
        dataset: { testid: "chip-cuisine-more" },
        onClick: () => { showAllCuisines = true; refresh(); },
      }, `More… (${hidden})`));
    } else if (showAllCuisines && all.length > CUISINE_CHIP_LIMIT) {
      chips.push(el("button", {
        type: "button",
        class: "chip chip-more",
        dataset: { testid: "chip-cuisine-less" },
        onClick: () => { showAllCuisines = false; refresh(); },
      }, "Less"));
    }

    cuisineRow.replaceChildren(...chips);
  }

  function renderPager(total) {
    const pages = totalPages(total, pageSize);
    if (pages <= 1) {
      pager.hidden = true;
      pager.replaceChildren();
      return;
    }
    pager.hidden = false;
    const prev = el("button", {
      type: "button",
      class: "pager-btn",
      dataset: { testid: "pager-prev" },
      disabled: page === 0,
      onClick: () => {
        page = clampPage(page - 1, total, pageSize);
        refresh();
      },
    }, "‹ Prev");
    const next = el("button", {
      type: "button",
      class: "pager-btn",
      dataset: { testid: "pager-next" },
      disabled: page >= pages - 1,
      onClick: () => {
        page = clampPage(page + 1, total, pageSize);
        refresh();
      },
    }, "Next ›");
    const label = el("span", {
      class: "pager-label",
      dataset: { testid: "pager-label" },
    }, `Page ${page + 1} of ${pages}`);
    pager.replaceChildren(prev, label, next);
  }

  function renderList(results) {
    list.replaceChildren(
      ...results.map((r) => {
        const isSelected = selected.has(r.slug);
        const inList = supermarket.has(r.slug);
        return el(
          "li",
          { class: `recipe-card ${isSelected ? "recipe-card-selected" : ""}`, dataset: { slug: r.slug } },
          el(
            "button",
            {
              type: "button",
              class: "recipe-card-btn",
              dataset: { slug: r.slug, testid: "recipe-card" },
              onClick: () => {
                if (selectMode) {
                  if (selected.has(r.slug)) selected.delete(r.slug);
                  else selected.add(r.slug);
                  updateBatchBtn();
                  renderList(results);
                } else {
                  onOpen(r.slug);
                }
              },
            },
            [
              el("img", {
                src: r.thumb_url || "images/recipes/_placeholder.webp",
                alt: "",
                loading: "lazy",
                class: "thumb",
              }),
              el("div", { class: "recipe-card-meta" }, [
                el("h3", { class: "recipe-card-title" }, r.title),
                el(
                  "p",
                  { class: "muted" },
                  [
                    r.cuisine,
                    r.diet ? DIET_LABELS[r.diet] : null,
                    r.total_time_min ? `${r.total_time_min} min` : null,
                    r.needs_review ? "needs review" : null,
                    inList ? "in list" : null,
                  ].filter(Boolean).join(" · "),
                ),
              ]),
              selectMode
                ? el("span", {
                    class: `recipe-card-check ${isSelected ? "checked" : ""}`,
                    dataset: { testid: isSelected ? "card-checked" : "card-unchecked" },
                  }, isSelected ? "✓" : "")
                : null,
            ],
          ),
        );
      }),
    );
    if (results.length === 0) {
      list.append(el("li", { class: "muted" }, "No matches."));
    }
  }

  let filtersOpen = false;    // collapsed by default; auto-opens when a filter is active

  function activeFilterCount() {
    return dietSet.size + cuisineSet.size;
  }

  function refresh() {
    const results = filteredResults();
    page = clampPage(page, results.length, pageSize);
    const { byDiet, byCuisine } = facetCounts(index, {
      query,
      diets: [...dietSet],
      cuisines: [...cuisineSet],
    });
    renderDietChips(byDiet);
    renderCuisineChips(byCuisine);
    renderList(sliceForPage(results, page, pageSize));
    renderPager(results.length);
    // Cart icon reflects BOTH roles: shows the running recipe count AND the
    // select-mode state (accent-coloured when selecting; neutral otherwise).
    cartCount.textContent = String(supermarket.size());
    selectToggle.setAttribute("aria-pressed", selectMode ? "true" : "false");
    selectToggle.classList.toggle("cart-toggle-active", selectMode);
    cartIcon.textContent = selectMode ? "✕" : "🛒";
    selectToggle.setAttribute(
      "aria-label",
      selectMode ? "Cancel multi-select" : "Select recipes to add to Supermarket",
    );
    updateBatchBtn();
    addBatchBtn.hidden = !selectMode;
    resultsSummary.textContent = `${results.length} recipe${results.length === 1 ? "" : "s"}`;

    // If a filter is active, keep the panel open — otherwise the counts shown
    // on the chips and the current filtered result are invisible to the shopper.
    if (activeFilterCount() > 0) filtersOpen = true;

    const n = activeFilterCount();
    filterToggle.textContent = n > 0 ? `Filters · ${n} active` : "Filters";
    filterToggle.setAttribute("aria-expanded", filtersOpen ? "true" : "false");
    filterToggle.dataset.active = String(n);
    filtersPanel.hidden = !filtersOpen;
  }

  input.addEventListener("input", () => {
    query = input.value;
    page = 0;
    refresh();
  });

  const clearFiltersBtn = el("button", {
    type: "button", class: "ghost chip-clear", dataset: { testid: "clear-filters" },
    onClick: () => { dietSet.clear(); cuisineSet.clear(); page = 0; refresh(); },
  }, "Clear filters");

  const filterToggle = el("button", {
    type: "button",
    class: "filter-toggle",
    id: "filter-toggle",
    dataset: { testid: "filter-toggle" },
    "aria-controls": "filter-panel",
    "aria-expanded": "false",
    onClick: () => { filtersOpen = !filtersOpen; refresh(); },
  }, "Filters");

  const filtersPanel = el("div", {
    class: "filters",
    id: "filter-panel",
    dataset: { testid: "filter-panel" },
    hidden: true,
  }, [
    el("div", { class: "filter-label" }, [el("span", {}, "Diet"), clearFiltersBtn]),
    dietRow,
    el("div", { class: "filter-label" }, "Country"),
    cuisineRow,
  ]);

  const outstanding = supermarket.size();

  const screen = el("section", { class: "screen screen-search", id: "screen-search" }, [
    el("header", { class: "app-header" }, [
      el("h1", {}, "Home Cooking"),
      selectToggle,
    ]),
    input,
    el("div", { class: "filter-header" }, [filterToggle, resultsSummary]),
    filtersPanel,
    list,
    pager,
    addBatchBtn,
    navBar("search", { outstanding, onSelect: onSelectTab }),
  ]);

  mount(root, screen);
  refresh();
  input.focus();

  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => {
      const next = pageSizeFor(window.innerWidth);
      if (next !== pageSize) {
        pageSize = next;
        page = 0;
        refresh();
      }
    });
  }
}
