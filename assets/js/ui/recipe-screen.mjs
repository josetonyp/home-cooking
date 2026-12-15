import { el, mount } from "./dom.mjs";
import { scaleIngredients } from "../sim/scaling.mjs";

function formatQuantity(qty) {
  if (typeof qty !== "number") return qty;
  if (Math.abs(qty - Math.round(qty)) < 0.001) return String(Math.round(qty));
  return qty.toFixed(2).replace(/\.?0+$/, "");
}

export function renderRecipeScreen(root, { recipe }, { onBack, onStartCooking }) {
  const baseServings = recipe.servings || 4;
  let currentServings = baseServings;

  const servingsLabel = el(
    "span",
    { id: "servings-value", class: "servings-value" },
    String(currentServings)
  );
  const ingredientsList = el("ul", { class: "ingredients", id: "ingredients-list" });

  function renderIngredients() {
    const scaled = scaleIngredients(recipe.ingredients, baseServings, currentServings);
    ingredientsList.replaceChildren(
      ...scaled.map((i) =>
        el(
          "li",
          { dataset: { ingredient: i.name, testid: "ingredient" } },
          [
            el(
              "span",
              { class: "ing-qty", dataset: { testid: "ingredient-qty" } },
              typeof i.quantity === "number"
                ? `${formatQuantity(i.quantity)} ${i.unit || ""}`.trim()
                : String(i.quantity)
            ),
            " ",
            el("span", { class: "ing-name" }, i.name),
            i.preparation ? el("span", { class: "muted" }, ` — ${i.preparation}`) : null,
          ]
        )
      )
    );
  }

  const minus = el(
    "button",
    {
      type: "button",
      class: "servings-btn",
      id: "servings-minus",
      "aria-label": "Fewer servings",
      onClick: () => {
        if (currentServings > 1) {
          currentServings -= 1;
          servingsLabel.textContent = String(currentServings);
          renderIngredients();
        }
      },
    },
    "−"
  );
  const plus = el(
    "button",
    {
      type: "button",
      class: "servings-btn",
      id: "servings-plus",
      "aria-label": "More servings",
      onClick: () => {
        if (currentServings < 12) {
          currentServings += 1;
          servingsLabel.textContent = String(currentServings);
          renderIngredients();
        }
      },
    },
    "+"
  );

  const startBtn = el(
    "button",
    {
      type: "button",
      class: "primary",
      id: "start-cooking",
      onClick: () => onStartCooking(recipe.slug),
    },
    "Start Cooking"
  );

  const backBtn = el(
    "button",
    { type: "button", class: "ghost", id: "back-to-search", onClick: onBack },
    "← Search"
  );

  const screen = el("section", { class: "screen screen-recipe", id: "screen-recipe" }, [
    backBtn,
    el("img", {
      class: "hero",
      src: (recipe.image && recipe.image.url) || "",
      alt: "",
      loading: "lazy",
    }),
    el("h1", { class: "recipe-title" }, recipe.title),
    recipe.description ? el("p", { class: "recipe-desc" }, recipe.description) : null,
    el("div", { class: "servings-control" }, [
      el("span", { class: "muted" }, "Servings"),
      minus,
      servingsLabel,
      plus,
    ]),
    el("h2", {}, "Ingredients"),
    ingredientsList,
    startBtn,
    recipe.needs_review
      ? el(
          "p",
          { class: "needs-review" },
          "This recipe is flagged for review — see notes in the source JSON."
        )
      : null,
  ]);

  mount(root, screen);
  renderIngredients();
}
