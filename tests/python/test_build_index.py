from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_index  # noqa: E402


def test_build_produces_index_with_five_recipes(tmp_path):
    index = build_index.build(
        recipes_dir=REPO_ROOT / "data" / "recipes",
        index_path=tmp_path / "index.json",
    )
    assert index["recipe_count"] == 5
    slugs = {r["slug"] for r in index["recipes"]}
    assert slugs == {
        "pissaladiere",
        "fruity-curry-chicken",
        "la-villa-country-bread",
        "korean-bibimbap-beef-spinach",
        "classic-cheesecake",
    }


def test_every_summary_has_a_thumb_url_and_ingredient_names():
    with (REPO_ROOT / "data" / "index.json").open(encoding="utf-8") as f:
        index = json.load(f)
    for entry in index["recipes"]:
        assert entry["thumb_url"], f"{entry['slug']}: missing thumb_url"
        assert isinstance(entry["ingredient_names"], list), entry["slug"]


def test_needs_review_recipes_are_flagged_in_index():
    with (REPO_ROOT / "data" / "index.json").open(encoding="utf-8") as f:
        index = json.load(f)
    flagged = {r["slug"] for r in index["recipes"] if r["needs_review"]}
    assert "korean-bibimbap-beef-spinach" in flagged
    assert "pissaladiere" in flagged


def test_every_image_url_points_to_an_existing_file():
    """MISSION invariant #3: every recipe has a photo."""
    for p in sorted((REPO_ROOT / "data" / "recipes").glob("*.json")):
        with p.open(encoding="utf-8") as f:
            recipe = json.load(f)
        image_url = recipe["image"]["url"]
        assert (REPO_ROOT / image_url).is_file(), f"{p.name}: {image_url} missing"
        thumb_url = recipe["image"]["thumb_url"]
        assert (REPO_ROOT / thumb_url).is_file(), f"{p.name}: {thumb_url} missing"
