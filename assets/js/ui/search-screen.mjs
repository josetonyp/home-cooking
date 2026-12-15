import { el, mount } from "./dom.mjs";
import { searchRecipes } from "../sim/search.mjs";

export function renderSearchScreen(root, { index }, onOpen) {
  const input = el("input", {
    type: "search",
    id: "search-input",
    placeholder: "Search by recipe or ingredient…",
    autocomplete: "off",
  });

  const list = el("ul", { class: "recipe-list", id: "recipe-list" });

  function renderList(results) {
    list.replaceChildren(
      ...results.map((r) =>
        el(
          "li",
          { class: "recipe-card", dataset: { slug: r.slug } },
          el(
            "button",
            {
              type: "button",
              class: "recipe-card-btn",
              dataset: { slug: r.slug, testid: "recipe-card" },
              onClick: () => onOpen(r.slug),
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
                  ]
                    .filter(Boolean)
                    .join(" · ")
                ),
              ]),
            ]
          )
        )
      )
    );
    if (results.length === 0) {
      list.append(el("li", { class: "muted" }, "No matches."));
    }
  }

  input.addEventListener("input", () => {
    renderList(searchRecipes(index, input.value));
  });

  const screen = el("section", { class: "screen screen-search", id: "screen-search" }, [
    el("header", { class: "app-header" }, el("h1", {}, "Home Cooking")),
    input,
    list,
  ]);

  mount(root, screen);
  renderList(searchRecipes(index, ""));
  input.focus();
}
