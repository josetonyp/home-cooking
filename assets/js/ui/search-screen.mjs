import { el, mount } from "./dom.mjs";
import { searchRecipes } from "../sim/search.mjs";
import { navBar } from "./nav-bar.mjs";

export function renderSearchScreen(root, { index, supermarket }, { onOpen, onSelectTab }) {
  let selectMode = false;
  const selected = new Set();

  const input = el("input", {
    type: "search",
    id: "search-input",
    placeholder: "Search by recipe or ingredient…",
    autocomplete: "off",
  });

  const list = el("ul", { class: "recipe-list", id: "recipe-list" });

  const selectToggle = el("button", {
    type: "button",
    class: "ghost",
    id: "select-toggle",
    dataset: { testid: "select-toggle" },
    onClick: () => {
      selectMode = !selectMode;
      selected.clear();
      refresh();
    },
  }, "Select");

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
                  renderList(lastResults);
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

  let lastResults = [];

  input.addEventListener("input", () => {
    lastResults = searchRecipes(index, input.value);
    renderList(lastResults);
  });

  selectToggle.textContent = selectMode ? "Cancel" : "Select";

  function refresh() {
    selectToggle.textContent = selectMode ? "Cancel" : "Select";
    updateBatchBtn();
    renderList(lastResults);
    addBatchBtn.hidden = !selectMode;
  }

  const outstanding = supermarket.size();

  const screen = el("section", { class: "screen screen-search", id: "screen-search" }, [
    el("header", { class: "app-header" }, [
      el("h1", {}, "Home Cooking"),
      selectToggle,
    ]),
    input,
    list,
    addBatchBtn,
    navBar("search", { outstanding, onSelect: onSelectTab }),
  ]);

  mount(root, screen);
  lastResults = searchRecipes(index, "");
  renderList(lastResults);
  refresh();
  input.focus();
}
