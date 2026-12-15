import { el } from "./dom.mjs";

// Bottom tab bar per MISSION §6.1 — three tabs, always visible after PIN.
// `active` is one of "search" | "supermarket" | "cook".
// The supermarket tab carries a badge of outstanding items (null hides it).

export function navBar(active, { outstanding = 0, onSelect }) {
  const tab = (key, label) => {
    const isActive = active === key;
    const node = el(
      "button",
      {
        type: "button",
        class: `tab ${isActive ? "tab-active" : ""}`,
        dataset: { tab: key, testid: `tab-${key}` },
        "aria-current": isActive ? "page" : null,
        onClick: () => onSelect(key),
      },
      [
        el("span", { class: "tab-label" }, label),
        key === "supermarket" && outstanding > 0
          ? el("span", { class: "tab-badge", dataset: { testid: "supermarket-badge" } },
               String(outstanding))
          : null,
      ],
    );
    return node;
  };

  return el("nav", { class: "nav-bar", "aria-label": "Main navigation" }, [
    tab("search", "Search"),
    tab("supermarket", "Supermarket"),
    tab("cook", "Cook"),
  ]);
}
