"""Combined unit-test runner: pytest (python pipeline) + node:test (sim modules).

Emits UNIT_COUNT=<total> on success so harness.config.json's unit_count_pattern
can pick up a single number. Exits non-zero if either suite fails.

Why one script instead of two harness `unit` commands: harness.config.json has
ONE 'unit' slot. Running both pytest and node here keeps the ladder honest
(a skipped half is caught: the combined count drops), and matches the PRD
stack (Python 3.11 pipeline + vanilla-JS sim).
"""
from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Prefer the project venv if it exists — the harness may invoke this script with
# the system python3 (which lacks pytest). Fall back to sys.executable so the
# script still works outside a venv (pytest will then need to be on that python).
_VENV_PY = ROOT / ".venv" / "bin" / "python"
PYTHON = str(_VENV_PY) if _VENV_PY.exists() else sys.executable


def run(cmd: list[str]) -> tuple[int, str]:
    p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def main() -> int:
    # --- pytest -----------------------------------------------------------
    py_rc, py_out = run([PYTHON, "-m", "pytest", "tests/python", "-q", "--no-header"])
    sys.stdout.write(py_out)
    if py_rc != 0:
        print("UNIT_FAIL pytest", flush=True)
        return py_rc

    m = re.search(r"(\d+)\s+passed", py_out)
    py_count = int(m.group(1)) if m else 0

    # --- node:test --------------------------------------------------------
    node = shutil.which("node")
    if node is None:
        print("UNIT_FAIL node not on PATH", flush=True)
        return 1

    node_files = sorted(str(f) for f in (ROOT / "tests" / "js").glob("*.mjs"))
    if not node_files:
        print("UNIT_FAIL no files under tests/js/*.mjs", flush=True)
        return 1

    nd_rc, nd_out = run([node, "--test", *node_files])
    sys.stdout.write(nd_out)
    if nd_rc != 0:
        print("UNIT_FAIL node:test", flush=True)
        return nd_rc

    # node:test summary looks like: "ℹ pass 11"
    m = re.search(r"ℹ\s+pass\s+(\d+)", nd_out)
    node_count = int(m.group(1)) if m else 0

    total = py_count + node_count
    if total == 0:
        print("UNIT_FAIL both suites reported 0 tests — a suite that ran nothing is not "
              "a suite that passed", flush=True)
        return 1

    print(f"UNIT_COUNT={total} pytest={py_count} node={node_count}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
