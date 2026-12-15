"""Enforce the one architectural rule: `assets/js/sim/` imports nothing DOM-ish.

Walks every `.mjs` / `.js` under `assets/js/sim/` and flags:
  * `import … from '../ui/…'` or `'…/ui/…'` paths
  * any reference to a browser-only global (`document`, `window`,
    `localStorage`, `navigator`, `location`, `fetch`, `alert`, `prompt`)

Access to those globals must go through ports injected by `assets/js/app.js`.

Exits non-zero on violation. Called from the auto-merge gate and from CI.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent
SIM_DIR = REPO_ROOT / "assets" / "js" / "sim"

BROWSER_GLOBALS = (
    "document",
    "window",
    "localStorage",
    "sessionStorage",
    "navigator",
    "location",
    "fetch",
    "alert",
    "prompt",
    "confirm",
    "XMLHttpRequest",
)

# word-boundary match for each global
GLOBAL_PATTERNS = [
    (name, re.compile(rf"(?<![A-Za-z0-9_$\.]){name}(?![A-Za-z0-9_$])"))
    for name in BROWSER_GLOBALS
]

UI_IMPORT_PATTERN = re.compile(
    r"""(?:import|from)\s+['"][^'"]*\bui/[^'"]*['"]""",
    re.VERBOSE,
)


def scan_file(path: Path) -> list[str]:
    violations: list[str] = []
    text = path.read_text(encoding="utf-8")

    for lineno, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.split("//", 1)[0]
        if UI_IMPORT_PATTERN.search(line):
            violations.append(f"{path.name}:{lineno}: imports from ui/")

        for name, pattern in GLOBAL_PATTERNS:
            if pattern.search(line):
                violations.append(
                    f"{path.name}:{lineno}: references browser global `{name}`"
                )

    return violations


def main() -> int:
    if not SIM_DIR.is_dir():
        print(f"sim directory not found: {SIM_DIR}", file=sys.stderr)
        return 1

    files = sorted(list(SIM_DIR.rglob("*.mjs")) + list(SIM_DIR.rglob("*.js")))
    if not files:
        print(f"no sim modules found under {SIM_DIR}", file=sys.stderr)
        return 1

    all_violations: list[str] = []
    for f in files:
        all_violations.extend(scan_file(f))

    if all_violations:
        print("SIM_PURITY_FAIL", file=sys.stderr)
        for v in all_violations:
            print(f"  {v}", file=sys.stderr)
        return 1

    print(f"SIM_PURITY_OK — {len(files)} sim module(s) checked")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
