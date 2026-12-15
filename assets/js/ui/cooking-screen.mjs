import { el, mount } from "./dom.mjs";
import {
  createCookingState,
  currentStep,
  advance,
  back,
  allDone,
} from "../sim/cooking-state.mjs";
import { navBar } from "./nav-bar.mjs";

export function renderCookingScreen(root, { recipe }, { onExit, onSelectTab }) {
  const onTab = onSelectTab || (() => {});
  const state = createCookingState(recipe);

  if (state.totalSteps === 0) {
    const empty = el("section", { class: "screen screen-cooking" }, [
      el("h1", {}, recipe.title),
      el("p", { class: "muted" }, "This recipe has no steps to cook — see the ingredients."),
      el("button", { type: "button", class: "ghost", onClick: onExit }, "← Back"),
    ]);
    mount(root, empty);
    return;
  }

  const stepCounter = el("p", { class: "step-counter", id: "step-counter" }, "");
  const stepTitle = el("h2", { class: "step-title", id: "step-title" }, "");
  const stepInstr = el("p", { class: "step-instruction", id: "step-instruction" }, "");

  const prevBtn = el(
    "button",
    {
      type: "button",
      class: "ghost",
      id: "step-prev",
      onClick: () => {
        back(state);
        render();
      },
    },
    "← Back"
  );

  const nextBtn = el(
    "button",
    {
      type: "button",
      class: "primary",
      id: "step-next",
      "data-testid": "step-next",
      onClick: () => {
        advance(state);
        render();
      },
    },
    "Next step →"
  );

  const screen = el("section", { class: "screen screen-cooking", id: "screen-cooking" }, [
    el(
      "header",
      { class: "cooking-header" },
      [
        el("button", { type: "button", class: "ghost", onClick: onExit }, "× Exit"),
        el("span", { class: "cooking-title" }, recipe.title),
      ]
    ),
    stepCounter,
    stepTitle,
    stepInstr,
    el("div", { class: "cooking-nav" }, [prevBtn, nextBtn]),
    navBar("cook", { outstanding: 0, onSelect: onTab }),
  ]);

  function render() {
    const step = currentStep(state);
    stepCounter.textContent = `Step ${state.currentIndex + 1} of ${state.totalSteps}`;
    stepTitle.textContent = step.title || `Step ${step.step_number}`;
    stepInstr.textContent = step.instruction || "";
    stepCounter.dataset.index = String(state.currentIndex);
    stepCounter.dataset.testid = "step-counter";
    nextBtn.textContent = allDone(state) ? "Done" : "Next step →";
    prevBtn.disabled = state.currentIndex === 0;
  }

  mount(root, screen);
  render();
}
