// Pure cooking-mode state machine. Takes a recipe, tracks which step is
// active and which are complete, exposes advance/back/markComplete/reset.

export function createCookingState(recipe) {
  const steps = (recipe && recipe.steps) || [];
  return {
    steps,
    totalSteps: steps.length,
    currentIndex: 0,
    completed: new Set(),
  };
}

export function currentStep(state) {
  if (!state || state.totalSteps === 0) return null;
  return state.steps[state.currentIndex] || null;
}

export function advance(state) {
  if (!state || state.totalSteps === 0) return state;
  state.completed.add(state.currentIndex);
  if (state.currentIndex < state.totalSteps - 1) {
    state.currentIndex += 1;
  }
  return state;
}

export function back(state) {
  if (!state || state.totalSteps === 0) return state;
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
  }
  return state;
}

export function isComplete(state, stepIndex) {
  return !!(state && state.completed.has(stepIndex));
}

export function allDone(state) {
  return !!(state && state.totalSteps > 0 && state.completed.size === state.totalSteps);
}
