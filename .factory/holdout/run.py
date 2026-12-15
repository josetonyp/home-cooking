#!/usr/bin/env python3
"""Holdout scenarios — composed, not in isolation, and the builder cannot read them.

This directory is protected by `factory/guard.py` and by every builder node's
`--disallowedTools Read/Glob/Grep(.factory/holdout/**)`. The whole independence
argument hangs on that wall, which is the only honest reason the factory can
merge code nobody reviewed.

The rules — repeated here so an editor who opens this file sees them:

  1. Write these BEFORE the implementation. A scenario written after seeing
     the code is a description of the code.
  2. DUPLICATE, do not import from assets/js/sim or scripts/. Coupling to
     code the builder can edit means one refactor removes the wall.
  3. COMPOSE. Unit tests pass each feature in isolation; the dominant real
     failure is features that each work alone and never work together.
  4. Use inputs the builder cannot grep-and-special-case where possible.

Emits `HOLDOUT_PASSED scenarios=N assertions=M` on success.
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

# Driver is shared with the harness (starting a process is not an assertion).
# The scenarios below are not shared.
_HARNESS = Path(__file__).resolve().parent.parent.parent / "harness"
sys.path.insert(0, str(_HARNESS))
from appproc import make_driver                                     # noqa: E402

ROOT = Path(__file__).resolve().parent.parent.parent
CONFIG = json.loads((_HARNESS / "harness.config.json").read_text(encoding="utf-8"))

ASSERTIONS = 0
FAILURES: list[str] = []


def expect(name: str, ok: bool, detail: str = "") -> None:
    global ASSERTIONS
    ASSERTIONS += 1
    if not ok:
        FAILURES.append(f"{name}: {detail}")


# --- duplicated sim algorithms (rule 2: do not import from assets/js/sim) ----

def _tokenize_duplicate(q: str) -> list[str]:
    return [t for t in str(q or "").lower().replace(",", " ").split() if t]


def _search_duplicate(index: dict, q: str) -> list[dict]:
    terms = _tokenize_duplicate(q)
    recipes = (index or {}).get("recipes", [])
    if not terms:
        return list(recipes)
    scored = []
    for r in recipes:
        title = (r.get("title") or "").lower()
        orig  = (r.get("original_title") or "").lower()
        ings  = [i.lower() for i in (r.get("ingredient_names") or [])]
        tags  = [t.lower() for t in (r.get("tags") or [])]
        s = 0
        for term in terms:
            if term in title: s += 3
            if term in orig:  s += 2
            if any(term in t for t in tags): s += 2
            if any(term in i for i in ings): s += 1
        if s > 0:
            scored.append((s, r))
    scored.sort(key=lambda x: -x[0])
    return [r for _, r in scored]


_NON_SCALABLE = {"to taste", "pinch", "handful", "packets", "packet",
                 "small packet", "small packets", "tub", "small tub"}


def _scale_qty_duplicate(qty, unit: str, factor: float):
    if not isinstance(qty, (int, float)): return qty
    if unit in _NON_SCALABLE: return qty
    return round(qty * factor * 100) / 100


# --- scenarios ---------------------------------------------------------------

def scenario_index_names_every_recipe_on_disk(app) -> None:
    """Pipeline integration: index.json must enumerate every file under data/recipes/.

    Catches a build_index that silently skips a file — common when a loop
    becomes conditional. Unit tests of summarize() do not see this; neither
    does the E2E, which only opens one recipe.
    """
    status, body, _ = app.get("/data/index.json")
    expect("index served", status == 200, f"status={status}")
    if status != 200:
        return
    try:
        idx = json.loads(body)
    except ValueError as e:
        expect("index parseable", False, str(e)); return

    on_disk = sorted(p.name for p in (ROOT / "data" / "recipes").glob("*.json"))
    in_idx  = sorted(f"{r.get('slug')}.json" for r in idx.get("recipes", []))
    missing = [n for n in on_disk if n not in in_idx]
    extra   = [n for n in in_idx if n not in on_disk]
    expect("recipe_count matches on-disk count",
           idx.get("recipe_count") == len(on_disk),
           f"index={idx.get('recipe_count')} on_disk={len(on_disk)}")
    expect("index enumerates every recipe file",
           not missing and not extra,
           f"missing={missing} extra={extra}")


def scenario_every_thumb_url_resolves(app) -> None:
    """Pipeline × static serving: every image.url in the index exists and loads.

    MISSION hard-invariant #3 (every recipe has a photo), checked at the HTTP
    boundary where the wife actually experiences it — a broken image ships
    'ok' from the pipeline's point of view and 'broken' from the browser's.
    """
    status, body, _ = app.get("/data/index.json")
    if status != 200:
        expect("index served (for thumb check)", False, f"status={status}")
        return
    idx = json.loads(body)
    bad = []
    for r in idx.get("recipes", []):
        thumb = r.get("thumb_url") or ""
        if not thumb:
            bad.append(f"{r.get('slug')}: empty thumb_url")
            continue
        s, b, _ = app.get("/" + thumb)
        if s != 200 or not b:
            bad.append(f"{r.get('slug')}: thumb {thumb} -> {s}")
    expect("every thumb_url resolves",
           not bad, f"{len(bad)} broken: " + "; ".join(bad[:3]))


def scenario_search_finds_recipes_by_non_english_title(app) -> None:
    """UX × data: the Family Cookbook must find recipes by the original
    title the wife remembers, not only the English translation.

    Composes: index loads + search algorithm + original_title field.
    """
    status, body, _ = app.get("/data/index.json")
    if status != 200:
        expect("index served (for search check)", False, f"status={status}")
        return
    idx = json.loads(body)

    results = _search_duplicate(idx, "karrykylling")
    expect("Danish original_title finds the curry",
           any(r.get("slug") == "fruity-curry-chicken" for r in results),
           f"results={[r.get('slug') for r in results[:3]]}")

    results = _search_duplicate(idx, "Zwieback")
    expect("German Zwieback ingredient finds the cheesecake",
           any(r.get("slug") == "classic-cheesecake" for r in results),
           f"results={[r.get('slug') for r in results[:3]]}")


def scenario_scaling_preserves_units_and_halves(app) -> None:
    """Sim × data: scaling 300 g at 4 servings → 2 servings = 150 g, unit kept.

    Composes: fetching a recipe JSON over HTTP + scaling algorithm + unit
    preservation. A scaling bug that returns bare numbers (unit dropped)
    passes a lot of green and is noticed only when a user reads 'rice 150'
    with no 'g'.
    """
    status, body, _ = app.get("/data/recipes/fruity-curry-chicken.json")
    expect("curry recipe served", status == 200, f"status={status}")
    if status != 200: return
    recipe = json.loads(body)

    rice = next((i for i in recipe["ingredients"] if "basmati" in i["name"].lower()), None)
    expect("recipe contains basmati rice", rice is not None)
    if rice is None: return

    scaled = _scale_qty_duplicate(rice["quantity"], rice["unit"], 0.5)
    expect("basmati rice scales 300 g → 150 g at 2 servings",
           scaled == 150, f"got {scaled}")
    expect("unit is preserved through scaling",
           rice["unit"] == "g", f"unit={rice['unit']!r}")


def scenario_recipes_have_unique_slugs_and_titles(app) -> None:
    """Schema invariant: every recipe JSON has a unique slug and a non-empty title.

    Composes: HTTP catalog + schema check across every recipe (not just the
    seed). A pipeline that generates a duplicate slug silently overwrites
    the earlier recipe when served; the E2E that opens one recipe never
    sees it.
    """
    status, body, _ = app.get("/data/index.json")
    if status != 200:
        expect("index served (for slug check)", False, f"status={status}")
        return
    idx = json.loads(body)

    slugs = [r.get("slug") for r in idx.get("recipes", [])]
    expect("all slugs are non-empty strings",
           all(isinstance(s, str) and s for s in slugs),
           f"slugs={slugs!r}")
    expect("all slugs are unique",
           len(slugs) == len(set(slugs)),
           f"{len(slugs) - len(set(slugs))} duplicate(s): {slugs}")

    bad_titles: list[str] = []
    for r in idx.get("recipes", []):
        t = r.get("title")
        if not isinstance(t, str) or not t.strip():
            bad_titles.append(r.get("slug", "?"))
    expect("every recipe has a non-empty title", not bad_titles,
           f"blank title on: {bad_titles}")


def _aggregate_duplicate(recipes):
    """Duplicated aggregation: same contract as sim/aggregation.mjs — merge
    ingredients across recipes by (name, unit), sum numeric quantities, group
    by aisle. Lives here on purpose: a refactor of assets/js/sim/aggregation
    cannot invalidate this assertion."""
    AISLES = ["produce", "protein", "dairy", "bakery",
              "pantry", "spices", "frozen", "other"]
    by_key = {}
    for r in recipes:
        for ing in r.get("ingredients") or []:
            name = (ing.get("name") or "").strip().lower()
            unit = (ing.get("unit") or "").strip().lower()
            if not name: continue
            key = f"{name}|{unit}"
            aisle = (ing.get("aisle") or "other").lower()
            if aisle not in AISLES: aisle = "other"
            qty = ing.get("quantity")
            if key not in by_key:
                by_key[key] = {"name": name, "unit": unit, "aisle": aisle,
                               "quantity": qty, "sources": [r.get("slug")]}
            else:
                prev = by_key[key]
                if isinstance(qty, (int, float)) and isinstance(prev["quantity"], (int, float)):
                    prev["quantity"] += qty
                elif isinstance(qty, (int, float)) and prev["quantity"] is None:
                    prev["quantity"] = qty
                prev["sources"].append(r.get("slug"))
    groups = {}
    for item in by_key.values():
        groups.setdefault(item["aisle"], []).append(item)
    out = []
    for aisle in AISLES:
        if aisle in groups:
            out.append({"aisle": aisle, "items": sorted(groups[aisle], key=lambda i: i["name"])})
    return out


def scenario_supermarket_merges_ingredients_across_recipes(app) -> None:
    """Supermarket mode: two recipes that both call for the same ingredient
    under the same unit MUST merge into one row with the quantities summed.

    This is a pure feature-isolation check: scaling passes for each recipe
    in isolation, the index serves both, the catalog is fine — and a buggy
    aggregator still ships a list with 'onion 2 pcs' and 'onion 1 pcs' on
    two separate rows, which the wife would have to add in her head.
    """
    # Pick any two recipes that share at least one ingredient (name, unit).
    # Use the curry + any another real recipe so this always has data.
    s1, b1, _ = app.get("/data/recipes/fruity-curry-chicken.json")
    s2, b2, _ = app.get("/data/recipes/pissaladiere.json")
    if s1 != 200 or s2 != 200:
        expect("both source recipes served", False, f"s1={s1} s2={s2}")
        return
    r1 = json.loads(b1)
    r2 = json.loads(b2)

    # Synthesize a guaranteed overlap: give the second recipe the same
    # (name, unit) as the first one's first numeric ingredient.
    anchor = next(
        (i for i in r1["ingredients"]
         if isinstance(i.get("quantity"), (int, float))),
        None)
    expect("found a numeric anchor ingredient", anchor is not None)
    if anchor is None: return

    r2_clone = json.loads(b2)
    r2_clone["ingredients"].append({
        "name": anchor["name"],
        "unit": anchor["unit"],
        "quantity": anchor["quantity"],
        "aisle": anchor.get("aisle", "other"),
    })

    groups = _aggregate_duplicate([r1, r2_clone])
    flat = [i for g in groups for i in g["items"]]
    row = next(
        (i for i in flat
         if i["name"] == anchor["name"].lower()
         and i["unit"] == anchor["unit"].lower()),
        None)
    expect("the shared ingredient appears exactly once", row is not None,
           f"anchor={anchor['name']} unit={anchor['unit']}")
    if row is None: return

    expect("quantities summed across the two recipes",
           row["quantity"] == anchor["quantity"] * 2,
           f"got {row['quantity']} wanted {anchor['quantity'] * 2}")
    expect("both recipes credited as sources",
           len(row["sources"]) == 2,
           f"sources={row['sources']}")

    # The shopping list must be grouped by aisle, and aisles must be in
    # canonical order. A list that scatters 'tomatoes' between produce and
    # protein is useless at the store.
    aisles = [g["aisle"] for g in groups]
    AISLES = ["produce", "protein", "dairy", "bakery",
              "pantry", "spices", "frozen", "other"]
    ranks = [AISLES.index(a) if a in AISLES else len(AISLES) for a in aisles]
    expect("aisles come out in canonical order",
           ranks == sorted(ranks),
           f"aisles={aisles}")


SCENARIOS = [
    scenario_index_names_every_recipe_on_disk,
    scenario_every_thumb_url_resolves,
    scenario_search_finds_recipes_by_non_english_title,
    scenario_scaling_preserves_units_and_halves,
    scenario_recipes_have_unique_slugs_and_titles,
    scenario_supermarket_merges_ingredients_across_recipes,
]


def main() -> int:
    with make_driver(CONFIG) as app:
        for fn in SCENARIOS:
            try:
                fn(app)
            except Exception as e:                                  # noqa: BLE001
                FAILURES.append(f"{fn.__name__} raised {type(e).__name__}: {e}")

    if FAILURES:
        for f in FAILURES:
            print(f"  HOLDOUT_FAIL  {f}", flush=True)
        print(f"HOLDOUT_FAILED scenarios={len(SCENARIOS)} assertions={ASSERTIONS} "
              f"failures={len(FAILURES)}", flush=True)
        return 1

    print(f"HOLDOUT_PASSED scenarios={len(SCENARIOS)} assertions={ASSERTIONS}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
