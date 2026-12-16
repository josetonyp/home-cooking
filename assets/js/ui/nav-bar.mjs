import { el } from "./dom.mjs";

// Top nav — three tabs with icon + label. Sticks to the top of the viewport.
// `active` is one of "search" | "mealplan" | "supermarket".
// The supermarket tab carries a badge of outstanding items (0 hides it).

const ICONS = {
  search:     `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  mealplan:   `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/></svg>`,
  supermarket:`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 8H6.5"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>`,
};

export function navBar(active, { outstanding = 0, onSelect }) {
  const tab = (key, label) => el("button", {
    type: "button",
    class: `tab ${active === key ? "tab-active" : ""}`,
    dataset: { tab: key, testid: `tab-${key}` },
    "aria-current": active === key ? "page" : null,
    onClick: () => onSelect(key),
  }, [
    el("span", { class: "tab-icon", "aria-hidden": "true", innerHTML: ICONS[key] || "" }),
    el("span", { class: "tab-label" }, label),
    key === "supermarket" && outstanding > 0
      ? el("span", { class: "tab-badge", dataset: { testid: "supermarket-badge" } }, String(outstanding))
      : null,
  ]);

  return el("nav", { class: "nav-bar nav-bar-top", "aria-label": "Main navigation" }, [
    tab("search", "Buscar"),
    tab("mealplan", "Plan"),
    tab("supermarket", "Compra"),
  ]);
}
