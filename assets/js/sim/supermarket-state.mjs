// Pure supermarket list state. The list is a map of recipe slug → the servings
// the wife wants to shop for. localStorage access goes through an injected
// `storage` port so this module imports nothing DOM-ish.
//
// The caller wires the port once in app.js:
//    const store = createSupermarketStore({ storage: localStorageAdapter });
//
// A null storage means in-memory only (used by node:test runs).

const LIST_KEY = "home_cooking:supermarket_list";
const CHECKED_KEY = "home_cooking:supermarket_checked";
const HIDE_STAPLES_KEY = "home_cooking:supermarket_hide_staples";

function safeParse(raw, fallback) {
  if (raw == null) return fallback;
  try {
    const v = JSON.parse(raw);
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}

export function createSupermarketStore({ storage = null } = {}) {
  const get = (k, fallback) => {
    if (!storage) return fallback;
    return safeParse(storage.getItem(k), fallback);
  };
  const put = (k, v) => storage && storage.setItem(k, JSON.stringify(v));

  let list = get(LIST_KEY, {});                // { slug: { servings } }
  let checked = new Set(get(CHECKED_KEY, []));  // ingredient keys
  let hideStaples = !!get(HIDE_STAPLES_KEY, false);

  function persistList() { put(LIST_KEY, list); }
  function persistChecked() { put(CHECKED_KEY, [...checked]); }
  function persistHideStaples() { put(HIDE_STAPLES_KEY, hideStaples); }

  return {
    list() { return { ...list }; },
    slugs() { return Object.keys(list); },
    size() { return Object.keys(list).length; },
    has(slug) { return Object.prototype.hasOwnProperty.call(list, slug); },

    add(slug, servings = 4) {
      if (!slug) return;
      list[slug] = { servings: Number(servings) || 4 };
      persistList();
    },
    remove(slug) {
      delete list[slug];
      persistList();
    },
    setServings(slug, servings) {
      if (!list[slug]) return;
      list[slug].servings = Number(servings) || 4;
      persistList();
    },
    clearList() {
      list = {};
      checked.clear();
      persistList();
      persistChecked();
    },

    checkedKeys() { return new Set(checked); },
    toggleCheck(key) {
      if (checked.has(key)) checked.delete(key);
      else checked.add(key);
      persistChecked();
    },
    clearChecked() {
      checked.clear();
      persistChecked();
    },

    hideStaples() { return hideStaples; },
    setHideStaples(v) {
      hideStaples = !!v;
      persistHideStaples();
    },
  };
}
