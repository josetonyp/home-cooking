import { el, mount } from "./dom.mjs";
import {
  createCookingState,
  currentStep,
  advance,
  back,
  allDone,
} from "../sim/cooking-state.mjs";
import { navBar } from "./nav-bar.mjs";

// Two cooking-mode layouts, user-selectable and remembered across sessions:
//   stepwise — one step at a time with Prev/Next buttons (the original)
//   all      — every step on one scrollable page, each with its own tick
//              box so she can keep her place without hunting for the next
//              numbered card.
// The default is 'stepwise' because the kitchen-at-arm's-length use case
// values large type and low cognitive load. The toggle lives in the header.

const MODE_KEY = "home_cooking:cook_mode";

function loadMode() {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    return raw === "all" ? "all" : "stepwise";
  } catch { return "stepwise"; }
}

function saveMode(m) {
  try { window.localStorage.setItem(MODE_KEY, m); } catch {}
}

export function renderCookingScreen(root, { recipe }, { onExit, onSelectTab }) {
  const onTab = onSelectTab || (() => {});
  const state = createCookingState(recipe);

  if (state.totalSteps === 0) {
    const empty = el("section", { class: "screen screen-cooking" }, [
      el("h1", {}, recipe.title),
      el("p", { class: "muted" }, "This recipe has no steps to cook — see the ingredients."),
      el("button", { type: "button", class: "ghost", onClick: onExit }, "← Back"),
      navBar("cook", { outstanding: 0, onSelect: onTab }),
    ]);
    mount(root, empty);
    return;
  }

  let mode = loadMode();

  const modeToggle = el("button", {
    type: "button",
    class: "cook-mode-toggle",
    id: "cook-mode-toggle",
    dataset: { testid: "cook-mode-toggle" },
    "aria-label": "Switch between one-step-at-a-time and all-steps-on-one-page",
    onClick: () => {
      mode = mode === "all" ? "stepwise" : "all";
      saveMode(mode);
      rerender();
    },
  }, "");

  const screenShell = el("section", { class: "screen screen-cooking", id: "screen-cooking" }, []);

  function renderStepwise() {
    const stepCounter = el("p", {
      class: "step-counter", id: "step-counter",
      dataset: { index: String(state.currentIndex), testid: "step-counter" },
    }, `Step ${state.currentIndex + 1} of ${state.totalSteps}`);
    const stepTitle = el("h2", { class: "step-title", id: "step-title" }, "");
    const stepInstr = el("p", { class: "step-instruction", id: "step-instruction" }, "");

    const step = currentStep(state);
    stepTitle.textContent = step.title || `Step ${step.step_number}`;
    stepInstr.textContent = step.instruction || "";

    const prevBtn = el("button", {
      type: "button", class: "ghost", id: "step-prev",
      disabled: state.currentIndex === 0,
      onClick: () => { back(state); renderStepwiseInPlace(); },
    }, "← Back");

    const nextBtn = el("button", {
      type: "button", class: "primary", id: "step-next",
      "data-testid": "step-next",
      onClick: () => { advance(state); renderStepwiseInPlace(); },
    }, allDone(state) ? "Done" : "Next step →");

    screenShell.replaceChildren(
      el("header", { class: "cooking-header" }, [
        el("button", { type: "button", class: "ghost", onClick: onExit }, "× Exit"),
        el("span", { class: "cooking-title" }, recipe.title),
        modeToggle,
      ]),
      stepCounter,
      stepTitle,
      stepInstr,
      el("div", { class: "cooking-nav" }, [prevBtn, nextBtn]),
      navBar("cook", { outstanding: 0, onSelect: onTab }),
    );
    modeToggle.textContent = "All steps";
    modeToggle.setAttribute("aria-pressed", "false");
    modeToggle.dataset.mode = "stepwise";
  }

  function renderStepwiseInPlace() {
    // Just re-render stepwise since the state changed.
    renderStepwise();
  }

  function renderAll() {
    const list = el("ol", { class: "all-steps", id: "all-steps", dataset: { testid: "all-steps" } });
    state.steps.forEach((step, i) => {
      const done = state.completed.has(i);
      const node = el("li", {
        class: `step-card ${done ? "step-done" : ""} ${i === state.currentIndex ? "step-current" : ""}`,
        dataset: { index: String(i), testid: "step-card" },
      }, [
        el("label", { class: "step-check-label" }, [
          el("input", {
            type: "checkbox", class: "step-check",
            checked: done,
            dataset: { testid: "step-check" },
            onChange: (e) => {
              if (e.target.checked) state.completed.add(i);
              else state.completed.delete(i);
              renderAll();
            },
          }),
          el("span", { class: "step-number" }, `Step ${step.step_number || (i + 1)}`),
        ]),
        el("h3", { class: "step-card-title" }, step.title || ""),
        el("p", { class: "step-card-instruction" }, step.instruction || ""),
        step.timer_min
          ? el("p", { class: "muted" }, `Timer: ${step.timer_min} min`)
          : null,
      ]);
      list.append(node);
    });

    screenShell.replaceChildren(
      el("header", { class: "cooking-header" }, [
        el("button", { type: "button", class: "ghost", onClick: onExit }, "× Exit"),
        el("span", { class: "cooking-title" }, recipe.title),
        modeToggle,
      ]),
      list,
      navBar("cook", { outstanding: 0, onSelect: onTab }),
    );
    modeToggle.textContent = "One step";
    modeToggle.setAttribute("aria-pressed", "true");
    modeToggle.dataset.mode = "all";
  }

  function rerender() {
    if (mode === "all") renderAll();
    else renderStepwise();
  }

  mount(root, screenShell);
  rerender();
}
