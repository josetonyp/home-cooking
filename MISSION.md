# Mission

<!--
  Owner: humans only. Protected — the factory cannot edit this file.
  Every workflow reads this on the base branch before checkout. Edit in human commits only.
-->

**Derived from:** `recetario.prd.md` (v1.0, 2026-12-15)
**Last reconciled with that PRD:** 2026-12-15

## What home-cooking is

A static, mobile-first, installable PWA served from GitHub Pages so one family (Jose and his wife) can find, shop for, and cook family recipes from a phone — offline, with a warm family-cookbook aesthetic. The content is seeded from 221 PDFs auditioned, filtered, translated to English, and normalized to 4 servings.

Single tenant (one family), single channel (one GH Pages site), zero backend. Those are not "current limitations" — they are the design.

## Who it is for

- **The wife.** Phone in the kitchen (hands busy, Wake Lock on), supermarket (no signal, one-handed), couch (planning the week).
- **Jose.** Maintains content locally; publishes new recipes via `git push`.

home-cooking is **not** a recipe platform, a social cookbook, a Marley Spoon clone, or a meal-planning SaaS.

## Core capabilities (in scope)

The factory may accept issues in these areas.

**Data pipeline (`scripts/`)**
- Convert PDFs in `Recetas/` → `data/recipes/<slug>.json`
- Translate titles, ingredients, steps to English
- Split multirecipe booklets into one JSON per recipe
- Normalize to `servings: 4`
- Extract hero photo from PDF; fall back to web search; fall back to AI generation
- Build `data/index.json` for instant search
- Log non-food exclusions to `data/excluded_files.json`
- Mark incomplete scans with `needs_review: true`

**Search Mode**
- Instant filter by title (English + original) and ingredient names
- Chip filters: category, total time, diet, allergen exclusion, favorites

**Recipe View**
- Servings scaler 1–12 with live recalculation
- `Add to Supermarket List` and `Start Cooking Mode` CTAs
- Personal notes in `localStorage`
- Collapsible nutrition panel

**Supermarket Mode**
- Offline grocery list aggregated across selected recipes
- Group by aisle (produce, protein, dairy, bakery, pantry, spices, frozen, other)
- "Hide pantry staples" toggle
- Big checkboxes, clear-all, clear-checked

**Cooking Mode**
- Step-by-step with Screen Wake Lock
- A− / A+ font sizing
- Integrated timer on steps with `timer_min`
- Scaled ingredients drawer (one tap, keeps step position)

**PWA shell**
- `manifest.json`, Service Worker (Cache First for assets/images, Stale-While-Revalidate for `index.json` and recipe JSONs)
- Installable on iOS Safari 16+ and Chrome Android

**Privacy**
- `robots.txt` with `Disallow: /`
- `<meta name="robots" content="noindex, nofollow">`
- 4–6-digit client-side PIN remembered in `localStorage`

**Local storage personal data**
- Favorites
- Per-recipe notes
- Supermarket list persistence
- Export / import JSON backup

## Out of scope (the factory must never build this)

Rejected at triage forever. Everything here is **"never"**, not "not yet". A reasonable person will ask for several of these.

**Backend / sync**
- No server. No cloud database. No API.
- No cross-device sync over the network.
- No real authentication (OAuth, Google Login, passwords). The PIN is NOT this.

**Content surfaces**
- No social features — comments, reactions, ratings, sharing, community recipes.
- No non-culinary content (perfume recipes, manuals, training docs — those are excluded).
- No multi-language UI. English only. Translations are one-way (sources → English).
- No in-web recipe editor. New recipes arrive via the local pipeline + `git push`.

**Platform**
- No native mobile or desktop app wrapper.
- No alternate input modes (voice search, image recognition, scan-to-recipe).

**Monetization / tracking**
- No ads, subscriptions, telemetry, or analytics beacons.

**Stack**
- No swap away from vanilla JS, Python pipeline, and GitHub Pages. Any proposal to "modernize" with a framework is drift.

## Hard invariants (not tunable by any issue)

1. **100% offline after first load.** Service Worker caches app shell, `index.json`, every recipe JSON, and every image. A PR that breaks offline is an auto-reject. Why: the wife uses this in the supermarket with no signal.
2. **PIN is client-side obfuscation only.** The repo is public. Anyone who views source sees the PIN. This is an accepted, stated limitation — not a defect. Any PR that argues for "real auth" is out of scope; any PR that implies the PIN provides security is auto-rejected.
3. **Every recipe has a photo.** `image.url` is required; the file at that path must exist. The factory never ships a recipe with a missing image.
4. **All recipe content is English.** `title`, `ingredients[*].name`, and `steps[*].instruction` are English. `original_title` preserves the source title in the source language.
5. **All recipes are normalized to `servings: 4`.** Scaling is a read-time operation in the UI, never baked into source JSON.
6. **Non-culinary content never enters `data/recipes/`.** It goes into `data/excluded_files.json` with a reason.
7. **Mobile-first.** iOS Safari 16+ and Chrome Android are the target. A UI change that regresses mobile is auto-rejected. Desktop and tablet are incidental.
8. **Simulation is separate from presentation.** The headless logic — search/filter, scaling math, aisle grouping, step-state machine, PIN check, offline cache policy, index build — lives under `assets/js/sim/` as importable ES modules, callable from Node for the `library` driver. The DOM view under `assets/js/ui/` depends on `sim/`, never the other way around. A PR mixing the two fails Gate 2 (code-enforced).
9. **No new runtime dependencies in the frontend.** Vanilla JS + browser APIs. The PRD says "zero-build or minimal build" — honor it. New `devDependencies` (Playwright, linter, type-checker) need a PR-body justification.
10. **Governance files are untouchable by the factory.** `MISSION.md`, `FACTORY_RULES.md`, `CLAUDE.md`, `AGENTS.md`, `FACTORY.md` — see FACTORY_RULES §5.
11. **Validation code is untouchable by the factory.** `harness/`, `.factory/holdout/`, `factory/gate.sh`, `factory/guard.py` — the judge is not amendable by the judged.
12. **`config.json` is human-only** — PIN value, `recipe_count` targets, feature flags.

## Allowed evolutions

- New recipes. Adding `data/recipes/<slug>.json` + its image is the main ongoing factory work.
- Pipeline quality: translation accuracy, aisle classification, image extraction robustness.
- Search ranking refinement.
- UX refinements inside the three modes (as long as invariants hold).

## Definition of done

Every change the factory ships clears all three gates. A PR skipping any is not done.

**Gate 1 — static checks and tests pass.**

```bash
python -m pytest tests/
npm run test
npm run lint
npm run typecheck
```

**Gate 2 — simulation purity: `assets/js/sim/` imports nothing from `assets/js/ui/` or browser-only globals.** Enforced in `scripts/check_sim_purity.py`. A violation fails the gate.

**Gate 3 — E2E as the wife (runs on every PR touching runnable code).**

1. Serve the static site (`python -m http.server` via the `http` driver).
2. Enter the PIN.
3. Search for a seed term present in the recipe set (e.g., `chicken`).
4. Tap the first result.
5. Scale servings to 2; verify a specific ingredient quantity updated (code-asserted).
6. Tap `Start Cooking Mode`.
7. Advance to step 2; step 1 shows as completed.
8. Observable result: step 2 content visible.

`APP_STARTED` and `E2E_PASSED` must appear with step count ≥ 8.

## Non-goals

home-cooking is not a platform, not multi-user, not a general cooking assistant, not a meal-planning SaaS, not a public recipe index.

When in doubt, the answer is "that is out of scope."

## Open questions — decisions nobody has made yet

Undecided, not forbidden. The factory **proposes** answers, records them in `.factory/decisions.md`, and the merge is held for a human. See `FACTORY_RULES.md` §7.

- **Q1 — Aisle taxonomy edge cases.** Where do `oat milk`, `tofu`, `canned beans`, `frozen peas` fit? The 8-aisle list is in the PRD; the mapping is not. Factory proposes a mapping table and records it.
- **Q2 — `needs_review` recipes in Search.** Show by default with a badge, hide behind a filter, or exclude entirely? Factory proposes "show with a badge".
- **Q3 — AI-generated photo prompt style.** Need a consistent prompt template so Gemini outputs feel coherent across the book. Factory proposes a baseline template and records it.
- **Q4 — `index.json` size budget.** PRD says `<150 KB` for ~230 recipes; what is dropped first when the count grows (e.g., `ingredient_names`, `tags`)? Factory proposes a priority order.

**These do stop the factory (irreversible list, FACTORY_RULES §7.3):**

- The PIN value in `config.json`.
- The Service Worker cache versioning strategy once in production.
- Schema changes to `data/recipes/<slug>.json` that invalidate already-published files.

## What the factory does NOT own — permanently human

The factory's scope is strictly smaller than the product's. A green gate never means "the product is good" — it means the layer a machine can check is intact.

- **Aesthetic.** Whether the Family Cookbook look reads warm, editorial, kitchen-heirloom (paper/cream palette, serif titles, sans body, hero photos).
- **Translation quality.** Whether a translated recipe sounds right in English — accurate words, natural phrasing, a family-cooking register rather than a technical one.
- **Photo coherence.** Whether photos look appetizing, especially AI-generated ones, and whether the book has a consistent visual voice.
- **Kitchen readability.** Whether Cooking Mode is legible at arm's length over a stove, in the wife's actual kitchen.

These are reviewed by Jose and his wife, on purpose, forever. The factory owns the pipeline correctness, data contract, headless logic, SW cache behavior, and automated gates — that is where the risk is, and that is what a machine can defend.
