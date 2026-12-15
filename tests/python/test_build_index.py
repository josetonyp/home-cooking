from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_index  # noqa: E402


SEED_SLUGS = {
    "pissaladiere",
    "fruity-curry-chicken",
    "la-villa-country-bread",
    "korean-bibimbap-beef-spinach",
    "classic-cheesecake",
}


def test_build_enumerates_every_recipe_on_disk(tmp_path):
    index = build_index.build(
        recipes_dir=REPO_ROOT / "data" / "recipes",
        index_path=tmp_path / "index.json",
    )
    on_disk = len(list((REPO_ROOT / "data" / "recipes").glob("*.json")))
    assert index["recipe_count"] == on_disk, (
        f"index says {index['recipe_count']} but {on_disk} JSONs are on disk — "
        "the pipeline silently skipped at least one file"
    )
    assert on_disk >= 5, f"only {on_disk} recipes on disk; the five seeds must survive"


def test_the_five_seed_slugs_are_still_in_the_index(tmp_path):
    index = build_index.build(
        recipes_dir=REPO_ROOT / "data" / "recipes",
        index_path=tmp_path / "index.json",
    )
    slugs = {r["slug"] for r in index["recipes"]}
    missing = SEED_SLUGS - slugs
    assert not missing, f"seed recipes missing from index: {missing}"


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
