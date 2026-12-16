// Meal plan — 7 days × {lunch, dinner} = 14 slots. Pure sim; persistence
// goes through an injected storage port (localStorage in prod). Multi-week
// history lives on disk but only the active plan is edited — switching is a
// follow-up.

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_LABELS = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
export const MEALS = ["lunch", "dinner"];
export const MEAL_LABELS = { lunch: "Lunch", dinner: "Dinner" };

const KEY = "home_cooking:meal_plan";

function emptyPlan() {
  const slots = {};
  for (const d of DAYS) for (const m of MEALS) slots[`${d}_${m}`] = null;
  return { slots, updated: new Date().toISOString() };
}

function safeParse(raw, fallback) {
  if (raw == null) return fallback;
  try { return JSON.parse(raw) || fallback; } catch { return fallback; }
}

export function slotId(day, meal) { return `${day}_${meal}`; }

export function createMealPlanStore({ storage = null } = {}) {
  let plan = storage ? safeParse(storage.getItem(KEY), emptyPlan()) : emptyPlan();
  if (!plan.slots) plan = emptyPlan();
  // Backfill any missing slot keys so UIs that iterate DAYS×MEALS never NPE.
  for (const d of DAYS) for (const m of MEALS) {
    const k = slotId(d, m);
    if (!(k in plan.slots)) plan.slots[k] = null;
  }

  function persist() {
    plan.updated = new Date().toISOString();
    if (storage) storage.setItem(KEY, JSON.stringify(plan));
  }

  return {
    slots() { return { ...plan.slots }; },
    get(day, meal) { return plan.slots[slotId(day, meal)] || null; },
    set(day, meal, slug) {
      plan.slots[slotId(day, meal)] = slug || null;
      persist();
    },
    clear(day, meal) { this.set(day, meal, null); },
    reset() { plan = emptyPlan(); persist(); },
    filledCount() {
      return Object.values(plan.slots).filter(Boolean).length;
    },
    uniqueSlugs() {
      return [...new Set(Object.values(plan.slots).filter(Boolean))];
    },
    updated() { return plan.updated; },
  };
}
