"""Build data/index.json from every data/recipes/*.json.

Reads one JSON per recipe, extracts the fields the Search view needs (title,
ingredient names, tags, allergens, timing, thumbnail), and writes a single
lightweight index. Run before every commit that adds or changes a recipe.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent
RECIPES_DIR = REPO_ROOT / "data" / "recipes"
INDEX_PATH = REPO_ROOT / "data" / "index.json"

INDEX_FIELDS = (
    "id",
    "slug",
    "title",
    "original_title",
    "category",
    "cuisine",
    "total_time_min",
    "servings",
    "tags",
    "allergens",
    "needs_review",
)


def summarize(recipe: dict) -> dict:
    thumb = ""
    img = recipe.get("image") or {}
    if isinstance(img, dict):
        thumb = img.get("thumb_url") or img.get("url") or ""

    ingredient_names = [
        i["name"]
        for i in recipe.get("ingredients", [])
        if isinstance(i, dict) and i.get("name")
    ]

    summary = {k: recipe.get(k) for k in INDEX_FIELDS}
    summary["thumb_url"] = thumb
    summary["ingredient_names"] = ingredient_names
    return summary


def build(recipes_dir: Path = RECIPES_DIR, index_path: Path = INDEX_PATH) -> dict:
    if not recipes_dir.is_dir():
        raise SystemExit(f"recipes directory not found: {recipes_dir}")

    recipe_paths = sorted(p for p in recipes_dir.glob("*.json"))
    if not recipe_paths:
        raise SystemExit(f"no recipes found in {recipes_dir}")

    summaries = []
    for path in recipe_paths:
        with path.open(encoding="utf-8") as f:
            try:
                recipe = json.load(f)
            except json.JSONDecodeError as e:
                raise SystemExit(f"{path.name}: invalid JSON — {e}")
        summaries.append(summarize(recipe))

    index = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "recipe_count": len(summaries),
        "recipes": summaries,
    }

    index_path.parent.mkdir(parents=True, exist_ok=True)
    with index_path.open("w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)
        f.write("\n")

    return index


if __name__ == "__main__":
    index = build()
    print(f"wrote {INDEX_PATH.relative_to(REPO_ROOT)} — {index['recipe_count']} recipes")
    sys.exit(0)
