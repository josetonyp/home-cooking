#!/usr/bin/env python3
"""MUTATION TESTING for home-cooking. Break the software on purpose; require the gate to notice.

    python harness/mutations/run.py

For each defect: copy the repo to a temp dir, apply one textual mutation to real
source, run the gate there, and require it to go RED. A mutation the gate misses
is a class of bug that can currently merge unreviewed.

HOME-COOKING NOTES (differs from the template):
  * COPY list matches this repo's layout (assets/scripts/data/images/tests/
    harness/.factory + the root config files + playwright config).
  * SYMLINK for heavy-but-read-only trees (node_modules, .venv, Recetas) so each
    throwaway build does not duplicate ~100 MB.

Emits MUTATIONS_TOTAL=N and MUTATIONS_CAUGHT=N. ci.py requires them to be equal.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DEFECTS = Path(__file__).resolve().parent / "defects.json"

# Trees the throwaway build needs. Everything here is small enough to copy.
COPY_TREES = ["assets", "scripts", "data", "images", "tests", "harness", ".factory"]
COPY_FILES = [
    "config.json", "index.html", "robots.txt",
    "package.json", "package-lock.json", "playwright.config.ts",
]
# Heavy, read-only. Symlinked into the throwaway so Playwright + pytest still work.
SYMLINK = ["node_modules", ".venv"]

SKIP_DIRS = {"__pycache__", ".git", "runs", "locks", "builds", ".worktrees",
             "test-results", "playwright-report"}


def build_copy(dest: Path) -> None:
    for name in COPY_TREES:
        src = ROOT / name
        if not src.exists(): continue
        shutil.copytree(src, dest / name,
                        ignore=shutil.ignore_patterns(*SKIP_DIRS),
                        symlinks=False)
    for name in COPY_FILES:
        src = ROOT / name
        if src.exists():
            shutil.copy(src, dest / name)
    for name in SYMLINK:
        src = ROOT / name
        if src.exists() and not (dest / name).exists():
            (dest / name).symlink_to(src.resolve())


def apply(dest: Path, d: dict) -> bool:
    """Textual mutation. Returns False if the anchor was not found."""
    target = dest / d["file"]
    if not target.exists(): return False
    body = target.read_text(encoding="utf-8")
    if d["find"] not in body: return False
    target.write_text(body.replace(d["find"], d["replace"], 1), encoding="utf-8")
    return True


def main() -> int:
    if not DEFECTS.exists():
        print("MUTATIONS_ABSENT no defects.json next to this script", flush=True)
        return 0

    defects = json.loads(DEFECTS.read_text(encoding="utf-8"))["defects"]
    total = caught = not_injected = 0

    print("MUTATION_START", flush=True)
    for d in defects:
        total += 1
        with tempfile.TemporaryDirectory(prefix="mut_") as td:
            dest = Path(td) / "build"
            dest.mkdir()
            build_copy(dest)

            if not apply(dest, d):
                not_injected += 1
                print(f"  NOT_INJECTED  {d['id']:<42} anchor not found in {d['file']}",
                      flush=True)
                continue

            # Rebuild the index after mutating scripts/ so a pipeline defect
            # actually reaches the index.json the holdout and E2E read.
            if d["file"].startswith("scripts/"):
                r = subprocess.run([sys.executable, "scripts/build_index.py"],
                                   cwd=dest, capture_output=True, text=True, timeout=30)
                # build_index may exit non-zero if the mutation makes it crash;
                # that still counts as caught (the gate would fail at static or
                # the E2E would never boot).

            env = dict(os.environ, FACTORY_IN_MUTATION="1")
            r = subprocess.run([sys.executable, "harness/ci.py"], cwd=dest, env=env,
                               capture_output=True, text=True, timeout=600)
            if r.returncode != 0:
                caught += 1
                step = "gate"
                for line in (r.stdout or "").splitlines():
                    if line.startswith("GATE_FAILED:"):
                        step = line.split(":", 1)[1].strip()
                print(f"  CAUGHT        {d['id']:<42} by {step}", flush=True)
            else:
                print(f"  ESCAPED       {d['id']:<42} <-- {d['why']}", flush=True)

    print(f"MUTATIONS_TOTAL={total}", flush=True)
    print(f"MUTATIONS_CAUGHT={caught}", flush=True)
    print(f"MUTATIONS_NOT_INJECTED={not_injected}", flush=True)
    if caught == total and not_injected == 0:
        print("MUTATIONS_OK", flush=True)
        return 0
    print("MUTATIONS_FAILED — every escaped defect is a class of bug that can "
          "currently merge unreviewed", flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main())
