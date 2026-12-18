// Multi-week meal plan. Pure sim.
//
// Model: { weeks: { "YYYY-MM-DD(monday)": { slots: {day_meal: slug|null}, updated } } }
// Rules:
//   * Past weeks (Monday < this Monday)        → read-only forever.
//   * Current week, past days (date < today)   → read-only.
//   * Current week, today + future days        → editable.
//   * Next week (any day)                      → editable.
// Next week is "la semana que viene" — Jose's wife plans the upcoming shop there.
//
// The store auto-creates the current + next week on first load. Older weeks
// kept around for reference; they never get edited.

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_LABELS_EN = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
export const DAY_LABELS_ES = { mon: "Lun", tue: "Mar", wed: "Mié", thu: "Jue", fri: "Vie", sat: "Sáb", sun: "Dom" };
export const DAY_LABELS = DAY_LABELS_EN;       // kept for callers that already import this
export const MEALS = ["lunch", "dinner"];
export const MEAL_LABELS = { lunch: "Lunch", dinner: "Dinner" };
export const MEAL_LABELS_ES = { lunch: "Comida", dinner: "Cena" };

const DAY_INDEX = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
const KEY = "home_cooking:meal_plan";

export function slotId(day, meal) { return `${day}_${meal}`; }

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

export function mondayOf(dateLike) {
  const d = startOfDay(dateLike);
  const dow = d.getDay();                        // 0 = Sun, 1 = Mon, …
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(dateLike, n) {
  const d = new Date(dateLike); d.setDate(d.getDate() + n); return d;
}

export function weekKey(mondayDate) {
  const y = mondayDate.getFullYear();
  const m = String(mondayDate.getMonth() + 1).padStart(2, "0");
  const d = String(mondayDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function slotDate(weekMondayKey, day) {
  const [y, m, d] = weekMondayKey.split("-").map(Number);
  const base = new Date(y, m - 1, d);
  return addDays(base, DAY_INDEX[day] || 0);
}

export function canEditSlot(weekMondayKey, day, today = new Date()) {
  const sd = startOfDay(slotDate(weekMondayKey, day));
  const t = startOfDay(today);
  return sd >= t;
}

function emptySlots() {
  const s = {};
  for (const d of DAYS) for (const m of MEALS) s[slotId(d, m)] = null;
  return s;
}

function safeParse(raw, fallback) {
  if (raw == null) return fallback;
  try { return JSON.parse(raw) || fallback; } catch { return fallback; }
}

export function createMealPlanStore({ storage = null, today = new Date() } = {}) {
  let data = storage ? safeParse(storage.getItem(KEY), null) : null;

  // Migrate v1 (single-plan) → v2 (weeks dict): v1 shape was { slots, updated }.
  // Treat the legacy plan as the current week.
  const currentMonday = mondayOf(today);
  const currentKey = weekKey(currentMonday);
  // Four editable weeks: current + 3 ahead. Jose plans up to a month out, with
  // past days still locked read-only by canEditSlot. nextKey kept as an alias
  // for the second week (legacy callers rely on it).
  const editableKeys = [0, 1, 2, 3].map((n) => weekKey(addDays(currentMonday, 7 * n)));
  const nextKey = editableKeys[1];

  if (data && !data.weeks && data.slots) {
    data = { weeks: { [currentKey]: { slots: data.slots, updated: data.updated } } };
  }
  if (!data || !data.weeks) data = { weeks: {} };

  function ensureWeek(k) {
    if (!data.weeks[k]) data.weeks[k] = { slots: emptySlots(), updated: new Date().toISOString() };
    else {
      for (const d of DAYS) for (const m of MEALS) {
        const id = slotId(d, m);
        if (!(id in data.weeks[k].slots)) data.weeks[k].slots[id] = null;
      }
    }
  }

  function persist() {
    if (storage) storage.setItem(KEY, JSON.stringify(data));
  }

  for (const k of editableKeys) ensureWeek(k);
  persist();

  function stamp(k) { data.weeks[k].updated = new Date().toISOString(); }

  return {
    currentWeekKey: () => currentKey,
    nextWeekKey: () => nextKey,
    editableWeekKeys: () => [...editableKeys],
    knownWeekKeys: () => Object.keys(data.weeks).sort(),
    weekLabel(k) {
      const [y, m, d] = k.split("-").map(Number);
      const base = new Date(y, m - 1, d);
      const end = addDays(base, 6);
      const fmt = (x) => `${x.getDate()} ${["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"][x.getMonth()]}`;
      let prefix = "Semana del";
      if (k === currentKey) prefix = "Esta semana —";
      else if (k === nextKey) prefix = "La semana que viene —";
      else if (k === editableKeys[2]) prefix = "En dos semanas —";
      else if (k === editableKeys[3]) prefix = "En tres semanas —";
      return `${prefix} ${fmt(base)} – ${fmt(end)}`;
    },
    slots(k) { ensureWeek(k); return { ...data.weeks[k].slots }; },
    get(k, day, meal) { ensureWeek(k); return data.weeks[k].slots[slotId(day, meal)] || null; },
    set(k, day, meal, slug) {
      ensureWeek(k);
      if (!canEditSlot(k, day, today)) return false;
      data.weeks[k].slots[slotId(day, meal)] = slug || null;
      stamp(k); persist();
      return true;
    },
    clear(k, day, meal) { return this.set(k, day, meal, null); },
    resetWeek(k) {
      ensureWeek(k);
      // Only wipe slots that are currently editable; leave past days alone.
      for (const d of DAYS) for (const m of MEALS) {
        if (canEditSlot(k, d, today)) data.weeks[k].slots[slotId(d, m)] = null;
      }
      stamp(k); persist();
    },
    canEdit(k, day) { return canEditSlot(k, day, today); },
    filledCount(k) {
      ensureWeek(k);
      return Object.values(data.weeks[k].slots).filter(Boolean).length;
    },
    uniqueSlugs(k) {
      ensureWeek(k);
      return [...new Set(Object.values(data.weeks[k].slots).filter(Boolean))];
    },
  };
}
