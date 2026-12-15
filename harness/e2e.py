"""E2E rung for home-cooking: drive the real app through Playwright.

The harness has already started python -m http.server on app.base; this
hands that URL to Playwright via E2E_BASE_URL and runs the TypeScript
spec at tests/e2e/search-to-cook.spec.ts.

Why shell out to `npx playwright test` instead of a Python-native driver:
the authoritative E2E is the TS spec that any contributor runs with
`npm run e2e`. Duplicating it in Python would mean two definitions of
'the wife cooks step 2 of a curry' and they would drift. The harness
just reads the E2E_PASSED marker the spec emits.

ci.py prints E2E_PASSED itself based on the return value, so this file
returns a step count and does not emit the marker of its own.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run_e2e(app) -> int | None:
    npx = shutil.which("npx")
    if npx is None:
        print("  FAIL  npx not on PATH — `npm install && npx playwright install chromium` first",
              flush=True)
        return None

    env = {**os.environ, "E2E_BASE_URL": app.base, "CI": "1"}
    try:
        p = subprocess.run(
            [npx, "playwright", "test", "--reporter=line"],
            cwd=str(ROOT),
            env=env,
            timeout=180,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
    except subprocess.TimeoutExpired:
        print("  FAIL  playwright timed out", flush=True)
        return None

    out = p.stdout or ""
    # Stream the playwright output so the gate log contains the per-step markers
    # ('E2E_STEP 1 app_booted' etc.) rather than only the summary line.
    print(out.strip(), flush=True)

    if p.returncode != 0:
        print("  FAIL  playwright exited non-zero", flush=True)
        return None

    m = re.search(r"E2E_PASSED steps=(\d+)", out)
    if not m:
        print("  FAIL  no E2E_PASSED marker in playwright output", flush=True)
        return None
    return int(m.group(1))
