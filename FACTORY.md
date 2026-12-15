# The factory

<!--
  Maintainer: whoever raises the autonomy dial. Protected — update on the same
  commit that raises the dial. A stale level here is a lie about what is running
  unattended.
-->

**Current autonomy level: 0** — workflows exist; nothing runs unattended.
**Raised to this level on:** 2026-12-15 (initial build)
**Stop button:** `touch .factory/STOP` in the repo root (local, works with network down) **and** apply the `factory:stop` label on any live issue (remote, phone-reachable). Either halts the dispatcher before the next cycle. See FACTORY_RULES §8 and `factory/state.py` stop-requested.
**Built from PRD:** `recetario.prd.md` — `MISSION.md` is its compression. Change one, change both, in the same commit.

## The process this encodes

Jose's existing GSD workflow, with the approvals removed:

| Node | GSD equivalent | What it reads | What it writes |
|---|---|---|---|
| `prime`  | `gsd-scan`             | the issue body, MISSION, FACTORY_RULES, CLAUDE, recetario.prd.md | `{{rundir}}/priming.md` |
| `plan`   | `gsd-plan-phase`        | priming + governance + recetario.prd.md | `{{rundir}}/plan.md` (premium model) |
| `implement` | `gsd-execute-phase`  | plan + CLAUDE, Bash scoped to `.venv/bin/python harness/ci.py --quick` | source edits, `{{rundir}}/implement.md` |
| `review` | `gsd-code-review`       | diff + governance (from base), run the gate | `{{rundir}}/review.md` |
| `judge`  | `gsd-verify-work`       | review, the harness output | `{{rundir}}/verdict.json` with `solves_issue: yes/no` |
| `fix`    | `gsd-code-review-fix`   | the review's findings | source edits, `{{rundir}}/fix.md` |
| `triage` | `gsd-discuss-phase`     | issue body, MISSION out-of-scope list | one of `factory:accepted`/`factory:rejected`/`factory:needs-human` |

The factory is this process, atomically, with no human approval between nodes. `factory/prompts/*.md` is where each node's instructions live; they are deliberately short and point back at the governance files.

## The five components, as built here

| # | Component | This repo's version |
|---|---|---|
| 1 | Workflow-driven repo | Claude Code via `factory/orchestrator.sh` (bash dispatcher + `factory/run-workflow.sh`) |
| 2 | The trigger | `crontab` on Jose's laptop, every 10 minutes, armed by `factory/install-trigger.sh --install` **once the dial moves off 0** |
| 3 | Deployment | GitHub Pages serves `main` directly (no separate deploy pipeline). `.github/workflows/scheduled-regression.yml` polls the live site daily and files a `priority:high` bug if the E2E fails |
| 4 | Guidance layer | `MISSION.md` · `FACTORY_RULES.md` · `CLAUDE.md` — all three on the protected list |
| 5 | Validation harness | `harness/ci.py` (http driver) + Playwright E2E. Holdout at `.factory/holdout/`, mutations at `harness/mutations/`, floor at `.factory/locks/floor.json` |

## The gates that are actually code

1. **`factory/gate.sh`** — asserts every marker in `FACTORY_REQUIRED_MARKERS` (`STATIC_OK UNIT_PASSED APP_STARTED E2E_PASSED HOLDOUT_PASSED MUTATIONS_OK PROTECTED_OK GATE_OK`), checks counts against `.factory/locks/floor.json`, refuses the merge when the raw output and the verdict disagree.
2. **`factory/guard.py`** — the protected list and the scope caps (500-line, 12-file). Fails **closed**: a diff that cannot be computed is not a diff that was checked.
3. **`scripts/check_sim_purity.py`** — enforces the simulation/presentation split (MISSION invariant #8). AST-level check; the agent cannot talk past it.

## The end-to-end path

The single user journey that gates every merge:

1. Open the app at `/` (GitHub Pages).
2. Enter the family PIN.
3. Search for `chicken`.
4. Tap the first recipe card.
5. Scale servings to 2; verify basmati rice reads `150 g`.
6. Tap `Start Cooking`.
7. Tap `Next step →`.
8. Verify step 2's content is visible.

Required step count: **8** (`E2E_PASSED steps=8`).

**Last deliberately broken and confirmed failing:** 2026-12-15 (initial build — `harness/mutations/defects.json` M3 `search-card-click-does-nothing` broke the flow at step 4; E2E caught it; MUTATIONS_OK is contingent on all 7 defects being caught).

## The autonomy ladder, and where we stop

| Level | Automatic | Reached |
|---|---|---|
| 0 | Workflows exist; nothing runs unattended. | **2026-12-15** |
| 1 | Labelled issue → PR opens. Every merge is a human click. | — |
| 2 | Validator runs and posts a verdict. Human still merges. | — |
| 3 | Validator auto-merges on green structural gates. **THE TARGET.** | — |
| 4 | Self-triage; scheduled regression files its own bugs. | — |
| 5 | Writes its own issues from `MISSION.md`. | — |

### Before raising the dial to 1, these must be true

- [ ] **One lap proven by hand.** File a real issue (e.g., *"add a new recipe from `Recetas/Kombucha_recipe.pdf`"*), run `bash factory/orchestrator.sh` by hand, watch every node, confirm the PR opens with sensible content.
- [ ] **`.factory/holdout/` and `harness/mutations/` are confirmed protected.** `python3 factory/guard.py` reports `PROTECTED_VIOLATION` when you deliberately `touch .factory/holdout/run.py` on a feature branch.
- [ ] **The stop button is confirmed working.** `touch .factory/STOP`, run the dispatcher, confirm it refuses; `rm .factory/STOP`, run again, confirm it proceeds.

### Before raising to 2, these must be true

- [ ] **Three laps at 1 without a false-accept.** No PR merged by hand that the validator would have blocked.
- [ ] **The scheduled regression is firing.** Trigger `.github/workflows/scheduled-regression.yml` manually once, confirm it opens an issue on failure (by pointing it at a dead URL for one run).

### Before raising to 3, these must be true

- [ ] **`factory_doctor --audit` is clean**, not just green on the quick checks.
- [ ] **The mutation suite goes RED on at least one new defect you introduce** — run `python harness/mutations/run.py` after adding an 8th defect targeting whatever the last few PRs touched. A ratchet nobody has tightened is a ratchet nobody has tested.
- [ ] **The holdout has caught at least one real escape in a controlled test** — flip a `search/original_title` assertion off in sim and confirm M7 escalates.
- [ ] **Cost is instrumented.** `factory/cost.py` has produced a dollar figure for a full lap, recorded below.

### Before raising to 4

- [ ] **Five merges at dial 3 with zero human-reverted PRs.**

### Before raising to 5

- [ ] **Twenty merges at 4; the triage backlog drops below 2 issues/week on its own.**

## Operating notes

- **Cost.** TBD — instrument on first lap at dial 1. Target ceiling: `FACTORY_MAX_BUDGET_USD=8` per issue (planning slot ~$1–3, implementing slot ~$2–4).
- **Model routing.** Planning slot: **Opus 4.7** (`FACTORY_MODEL_PREMIUM=opus`). Implementation slot: **Sonnet 4.6** (`FACTORY_MODEL_CHEAP=sonnet`). Cached reads dominate cost; premium in exactly one slot buys most of the quality of both.
- **Where this runs.** Jose's laptop, via `crontab` every 10 minutes (armed only after dial > 0). NOT GitHub Actions — a polling dispatcher cannot be silently skipped the way a `GITHUB_TOKEN` push-triggered one can (see `references/deployment.md` trap).
- **What reaches a human.** Only `factory:needs-human` and `factory:stop`. Delivered via `FACTORY_NOTIFY_CMD` (macOS `osascript` notification by default). Everything else is written to `.factory/needs-human.md` and waits.
- **Known gotchas for this repo.**
  - The PIN in `config.json` is client-side obfuscation on a public repo — not auth. MISSION invariant #2. Any PR arguing otherwise is auto-rejected.
  - Service Worker cache versioning is irreversible once in production (FACTORY_RULES §7.3). Any change to `sw.js` must be a human commit.
  - The `images/recipes/` directory can grow if photo WebPs drift past the 150 KB / 35 KB caps. If GH Pages' 1 GB soft limit threatens, Jose can wire an S3 bucket (see `~/.claude/projects/-Users-josetonyp-Workspace-webFactory-recetario/memory/reference_s3_bucket_fallback.md`).
  - GitHub Pages serves `main` directly — no `gh-pages` branch, no separate deploy workflow — so the `GITHUB_TOKEN` push-trigger trap does not apply here. The scheduled regression is the watchdog that catches silent-death cases.
  - Scheduled workflows stop firing after 60 days of repo inactivity on public repos. Any human commit resets the counter.

## How to prove the first lap by hand

Before touching the dial:

1. **Seed one acceptable issue.** Example title: *"Add a kombucha recipe from `Recetas/Kombucha_recipe.pdf`"*. Label `factory:accepted` + `priority:medium`.
2. **Run the dispatcher by hand, one cycle.**
   ```bash
   bash factory/orchestrator.sh --once
   ```
   Watch each node's output land under `.factory/runs/<run-id>/`.
3. **Inspect the opened PR.** Check:
   - the diff only touches `data/recipes/*.json`, `data/index.json`, and `images/recipes/*.webp`
   - the harness gate (`.venv/bin/python harness/ci.py`) is green
   - `MUTATIONS_OK` holds even with the new recipe in place
   - the review node's verdict is `solves_issue: yes`
4. **Merge by hand** (`gh pr merge --squash`).
5. **Push to main.** Confirm GH Pages redeploys and the live site shows the new recipe.
6. **Only then,** edit `FACTORY_AUTONOMY=1` in `factory/config.sh` and run `bash factory/install-trigger.sh --install`.

## Incident log

Append only. Every entry is a rule that now exists because of it.

| Date | What happened | What changed as a result |
|---|---|---|
| 2026-12-15 | Build day — no incidents yet. | — |
