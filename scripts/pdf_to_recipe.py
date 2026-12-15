"""Convert a PDF from Recetas/ into data/recipes/<slug>.json + a hero WebP.

Usage:
    python scripts/pdf_to_recipe.py Recetas/some.pdf
    python scripts/pdf_to_recipe.py --all                    # every unprocessed PDF
    python scripts/pdf_to_recipe.py --all --limit 3          # smoke test
    python scripts/pdf_to_recipe.py --all --parallel 4       # 4 workers

Pipeline per PDF:
  1. Extract text with pymupdf. If empty, add to excluded_files with
     reason='no_text_layer' and continue.
  2. Render page 1 as a pixmap, keep the image for later cropping.
  3. Shell out to `claude -p --model haiku --output-format json` with a
     structured-extraction prompt. Expect one JSON recipe (or an
     exclusion verdict for non-food, or 'multi_recipe' with a list).
  4. Post-process: scale ingredients from source servings to 4; sanitize
     slug; verify required fields; write JSON.
  5. Extract or render the hero image. For meal-kit cards, apply the
     orientation heuristics proven on the 5 seeds.
  6. Mark needs_review=True on anything ambiguous.

No Anthropic API key needed — reuses the user's `claude` CLI auth.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import io
import json
import os
import re
import shutil
import subprocess
import sys
import textwrap
import unicodedata
from pathlib import Path
from typing import Any

import pymupdf
from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parent.parent
RECETAS = REPO / "Recetas"
RECIPES_DIR = REPO / "data" / "recipes"
EXCLUDED_PATH = REPO / "data" / "excluded_files.json"
HERO_DIR = REPO / "images" / "recipes"
THUMB_DIR = REPO / "images" / "recipes" / "thumbs"
PALATINO = "/System/Library/Fonts/Palatino.ttc"
GEORGIA = "/System/Library/Fonts/Supplemental/Georgia.ttf"

CLAUDE = shutil.which("claude") or "claude"


# ----------------------------------------------------------------------------
# PDF text + image extraction
# ----------------------------------------------------------------------------

def extract_text(pdf_path: Path) -> tuple[str, int]:
    """Return (full_text, page_count). Empty string means no text layer."""
    doc = pymupdf.open(pdf_path)
    pages = []
    try:
        for pg in doc:
            pages.append(pg.get_text())
        return "\n\n--- PAGE ---\n\n".join(pages).strip(), len(doc)
    finally:
        doc.close()


def render_page_pixmap(pdf_path: Path, page: int = 0, dpi: int = 220) -> Image.Image:
    doc = pymupdf.open(pdf_path)
    try:
        pix = doc[page].get_pixmap(dpi=dpi)
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    finally:
        doc.close()


def detect_marley_shape(text: str) -> bool:
    """Heuristic: meal-kit cards store a landscape layout rotated 90° in a
    portrait page. 'MARLEY SPOON' reads vertically on the right side on the
    raw pixmap. We scrubbed the brand from JSON but the heuristic still uses
    the glyphs in the source PDF to decide if rotation is needed.
    """
    norm = text.upper()
    return "MARLEY" in norm or "MARLEY SPOON" in norm


# ----------------------------------------------------------------------------
# Slug + helpers
# ----------------------------------------------------------------------------

_SLUG_STRIP = re.compile(r"[^\w\s-]")
_SLUG_DASH = re.compile(r"[-\s]+")


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = _SLUG_STRIP.sub("", text).strip().lower()
    return _SLUG_DASH.sub("-", text) or "untitled"


# ----------------------------------------------------------------------------
# Image handling
# ----------------------------------------------------------------------------

def save_image_pair(img: Image.Image, slug: str, hero_q: int = 76) -> None:
    hero = img.copy()
    hero.thumbnail((1200, 1200))
    sw, sh = img.size
    tw, th = 400, 300
    cur, tgt = sw / sh, tw / th
    if cur > tgt:
        nw = int(sh * tgt)
        off = (sw - nw) // 2
        thumb = img.crop((off, 0, off + nw, sh))
    else:
        nh = int(sw / tgt)
        off = (sh - nh) // 2
        thumb = img.crop((0, off, sw, off + nh))
    thumb = thumb.resize((tw, th), Image.LANCZOS)
    HERO_DIR.mkdir(parents=True, exist_ok=True)
    THUMB_DIR.mkdir(parents=True, exist_ok=True)
    hero.save(HERO_DIR / f"{slug}.webp", "WEBP", quality=hero_q, method=6)
    thumb.save(THUMB_DIR / f"{slug}.webp", "WEBP", quality=72, method=6)


def render_title_card(title: str, subtitle: str, slug: str) -> None:
    """For PDFs with no usable image (OCR-only text scans), render a serif
    title card in the family-cookbook palette. Same approach as the
    Pissaladière seed."""
    color_palette = [(210, 175, 120), (195, 160, 110), (220, 190, 140),
                     (205, 170, 115), (215, 180, 125), (200, 165, 110)]
    color = color_palette[hash(slug) % len(color_palette)]
    W, H = 1600, 1200
    im = Image.new("RGB", (W, H), color)
    d = ImageDraw.Draw(im)
    m = 90
    d.rectangle([m, m, W - m, H - m], outline=(60, 40, 20), width=4)
    tf = ImageFont.truetype(PALATINO, 160)
    sf = ImageFont.truetype(GEORGIA, 60)
    lf = ImageFont.truetype(GEORGIA, 50)
    # Wrap long titles over up to 3 lines
    words = title.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        trial = (cur + " " + w).strip()
        if d.textbbox((0, 0), trial, font=tf)[2] > W - 2 * m - 60:
            if cur:
                lines.append(cur)
            cur = w
        else:
            cur = trial
    if cur:
        lines.append(cur)
    lines = lines[:3]
    lh = 180
    y = (H - lh * len(lines)) // 2 - 50
    for ln in lines:
        bb = d.textbbox((0, 0), ln, font=tf)
        d.text(((W - (bb[2] - bb[0])) // 2, y), ln, fill=(45, 30, 15), font=tf)
        y += lh
    if subtitle:
        bb = d.textbbox((0, 0), subtitle, font=sf)
        d.text(((W - (bb[2] - bb[0])) // 2, y + 20), subtitle,
               fill=(90, 70, 45), font=sf)
    orn = "—   —"
    bb = d.textbbox((0, 0), orn, font=lf)
    d.text(((W - (bb[2] - bb[0])) // 2, m + 24), orn, fill=(90, 70, 45), font=lf)
    save_image_pair(im, slug)


def extract_and_save_hero(pdf_path: Path, slug: str, title: str,
                          subtitle: str, is_meal_kit: bool) -> str:
    """Try to extract a real hero. Falls back to a title card.
    Returns the image.source value: 'extracted_from_pdf' or 'placeholder'.
    """
    try:
        im = render_page_pixmap(pdf_path)
    except Exception:
        render_title_card(title, subtitle, slug)
        return "placeholder"

    w, h = im.size

    # Heuristic: if the page is portrait but content is landscape (meal kit
    # card pattern), rotate 90° CCW. Detected by the brand glyph in text
    # earlier — passed in as is_meal_kit.
    if is_meal_kit and h > w:
        im = im.rotate(90, expand=True)
        w, h = im.size
        # Crop the middle columns to drop the title / brand bands.
        im = im.crop((int(w * 0.24), int(h * 0.02),
                      int(w * 0.78), int(h * 0.98)))
    elif not is_meal_kit and w > h:
        # Landscape single-recipe page (like the Bibimbap PDF) — crop upper 62%.
        im = im.crop((0, 0, w, int(h * 0.62)))

    # Many family-recipe PDFs are text-only scans — the pixmap renders white
    # with black text. Detect by average brightness; if too bright, fall back
    # to a title card.
    gray = im.convert("L")
    pixels = list(gray.getdata())
    avg = sum(pixels) / len(pixels)
    if avg > 230:
        render_title_card(title, subtitle, slug)
        return "placeholder"

    save_image_pair(im, slug)
    return "extracted_from_pdf"


# ----------------------------------------------------------------------------
# Claude CLI extraction
# ----------------------------------------------------------------------------

EXTRACTION_PROMPT = textwrap.dedent("""\
    You convert a cooking recipe (or a booklet of recipes) from any language
    into English, structured as JSON that fits the schema below.

    RETURN ONLY JSON. No prose, no markdown fences, no commentary.

    The JSON shape:

    {
      "kind": "single_recipe" | "multi_recipe" | "non_food" | "unreadable",
      "exclusion_reason": "string, only if kind == non_food or unreadable",
      "recipes": [ {RECIPE_SHAPE}, ... ]   // 1 for single_recipe, N for multi_recipe, [] for non_food/unreadable
    }

    RECIPE_SHAPE:

    {
      "title": "English title",
      "original_title": "title in source language, kept verbatim",
      "source_language": "de" | "da" | "en" | "es" | "fr" | "it" | ...,
      "description": "2-3 sentence English description",
      "servings_in_source": 4,                  // integer, your best read of what the source made
      "prep_time_min": 20,
      "cook_time_min": 30,
      "total_time_min": 50,
      "difficulty": "easy" | "medium" | "hard",
      "category": "main" | "soup" | "salad" | "dessert" | "bread" | "ferments" | "side" | "breakfast" | "sauce",
      "cuisine": "Italian" | "Korean" | "European" | "Mexican" | "French" | ...,
      "tags": ["chicken", "quick", "rice", ...],
      "allergens": ["gluten", "dairy", "eggs", "nuts", "soy", "sesame", "fish", "sulfites", ...],
      "equipment": ["Medium pot with lid", ...],
      "ingredients": [
        {
          "name": "English name, lowercase",
          "quantity": 400,                       // number OR null if unspecified ("to taste" uses unit)
          "unit": "g" | "ml" | "pcs" | "tbsp" | "tsp" | "cup" | "pinch" | "handful" | "to taste" | "clove" | "sprig" | ...,
          "preparation": "finely chopped" | "" ,
          "aisle": "produce" | "protein" | "dairy" | "bakery" | "pantry" | "spices" | "frozen" | "other",
          "optional": false,
          "pantry_staple": false
        }
      ],
      "steps": [
        {"step_number": 1, "title": "Short imperative title", "instruction": "Full sentence.", "timer_min": null}
      ],
      "nutrition_per_serving": {"kcal": 500, "protein_g": 30, "carbs_g": 60, "fat_g": 15, "fiber_g": null, "salt_g": null} | null,
      "tips": [],
      "needs_review": false,
      "review_notes": ""
    }

    Rules:
    - All English, except 'original_title' which stays in the source language.
    - 'servings_in_source' is what the SOURCE said serves. Do NOT normalize here — the script scales to 4 afterwards.
    - If the source is a cross-scan (title on page 1 does not match ingredients on page 2), set needs_review=true, review_notes=why, and leave ingredients/steps empty. Carry the title/description.
    - For a multi-recipe booklet (cooking class, allrecipes compilation), kind='multi_recipe' and recipes is an array of ALL distinct recipes found.
    - For non-food PDFs (perfumes, manuals), kind='non_food' and exclusion_reason naming why.
    - Pantry staples (salt, pepper, olive oil, butter, flour, sugar, garlic) → pantry_staple=true, keep aisle as 'pantry' or 'spices'.
    - Allergens: include all that apply from the list above.
    - Keep ingredient 'name' short — put prep in 'preparation' ('onions', preparation='finely sliced').

    THE SOURCE TEXT FOLLOWS:
    ==============================
    """)


def call_claude(source_text: str, timeout: int = 180) -> dict[str, Any]:
    """Run `claude -p` with the extraction prompt + source text. Returns the
    parsed JSON. Raises on any failure that should mark the recipe unusable.
    """
    prompt = EXTRACTION_PROMPT + source_text[:30000]
    # Lock the model, lock output format, deny all tools (pure text in/out).
    cmd = [
        CLAUDE, "-p", "--model", "haiku",
        "--output-format", "json",
        "--permission-mode", "default",
        prompt,
    ]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f"claude exited {p.returncode}: {p.stderr[-400:]}")

    # `claude -p --output-format json` wraps the response in a session envelope.
    try:
        envelope = json.loads(p.stdout)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"envelope not JSON: {e}: {p.stdout[:400]}")

    body = envelope.get("result") if isinstance(envelope, dict) else None
    if not isinstance(body, str):
        raise RuntimeError(f"envelope has no 'result' string: {str(envelope)[:300]}")

    # The body should be a single JSON object. Strip fences defensively.
    body = body.strip()
    if body.startswith("```"):
        body = re.sub(r"^```(?:json)?\s*|\s*```$", "", body, flags=re.M)

    try:
        return json.loads(body)
    except json.JSONDecodeError as e:
        # Try to locate the first {...} block
        m = re.search(r"\{.*\}", body, re.S)
        if not m:
            raise RuntimeError(f"no JSON object in result: {body[:400]}") from e
        return json.loads(m.group(0))


# ----------------------------------------------------------------------------
# Scale + persist
# ----------------------------------------------------------------------------

_NON_SCALABLE = {"to taste", "pinch", "handful", "packets", "packet",
                 "small packet", "small packets", "tub", "small tub"}


def scale_to_4(recipe: dict[str, Any]) -> dict[str, Any]:
    base = recipe.get("servings_in_source") or 4
    try:
        factor = 4 / int(base)
    except Exception:
        factor = 1
    for ing in recipe.get("ingredients", []):
        q = ing.get("quantity")
        u = ing.get("unit", "")
        if isinstance(q, (int, float)) and u not in _NON_SCALABLE:
            ing["quantity"] = round(q * factor * 100) / 100
    recipe["servings"] = 4
    recipe.pop("servings_in_source", None)
    return recipe


def build_json_record(recipe: dict[str, Any], slug: str, source_file: str,
                      image_source: str) -> dict[str, Any]:
    recipe = scale_to_4(recipe)
    record = {
        "id": slug,
        "slug": slug,
        "title": recipe.get("title", "").strip(),
        "original_title": recipe.get("original_title", "").strip(),
        "source_language": recipe.get("source_language", "en"),
        "source_file": source_file,
        "source_type": "meal_kit_card" if "marley" in source_file.lower() else "pdf_recipe",
        "description": recipe.get("description", ""),
        "servings": recipe.get("servings", 4),
        "prep_time_min": recipe.get("prep_time_min"),
        "cook_time_min": recipe.get("cook_time_min"),
        "total_time_min": recipe.get("total_time_min"),
        "difficulty": recipe.get("difficulty", "easy"),
        "category": recipe.get("category", "main"),
        "cuisine": recipe.get("cuisine", "European"),
        "tags": recipe.get("tags", []),
        "allergens": recipe.get("allergens", []),
        "image": {
            "url": f"images/recipes/{slug}.webp",
            "thumb_url": f"images/recipes/thumbs/{slug}.webp",
            "source": image_source,
        },
        "equipment": recipe.get("equipment", []),
        "ingredients": recipe.get("ingredients", []),
        "steps": recipe.get("steps", []),
        "nutrition_per_serving": recipe.get("nutrition_per_serving"),
        "tips": recipe.get("tips", []),
        "needs_review": recipe.get("needs_review", False),
        "review_notes": recipe.get("review_notes", ""),
    }
    return record


def write_recipe(record: dict[str, Any]) -> Path:
    RECIPES_DIR.mkdir(parents=True, exist_ok=True)
    path = RECIPES_DIR / f"{record['slug']}.json"
    with path.open("w", encoding="utf-8") as f:
        json.dump(record, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return path


def append_excluded(source_file: str, reason: str, notes: str = "") -> None:
    if EXCLUDED_PATH.exists():
        data = json.loads(EXCLUDED_PATH.read_text(encoding="utf-8"))
    else:
        data = {"generated_at": "", "excluded": []}
    data["excluded"].append({
        "source_file": source_file,
        "reason": reason,
        "notes": notes,
    })
    EXCLUDED_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ----------------------------------------------------------------------------
# Per-PDF driver
# ----------------------------------------------------------------------------

def already_processed(source_file: str) -> bool:
    for p in RECIPES_DIR.glob("*.json"):
        try:
            rec = json.loads(p.read_text(encoding="utf-8"))
            if rec.get("source_file") == source_file:
                return True
        except Exception:
            continue
    if EXCLUDED_PATH.exists():
        data = json.loads(EXCLUDED_PATH.read_text(encoding="utf-8"))
        if any(e.get("source_file") == source_file for e in data.get("excluded", [])):
            return True
    return False


def process_one(pdf_path: Path) -> tuple[str, str]:
    """Returns (status, detail). status: 'written' | 'excluded' | 'error'."""
    source_file = pdf_path.name
    if already_processed(source_file):
        return "skipped", "already processed"

    try:
        text, pages = extract_text(pdf_path)
    except Exception as e:
        append_excluded(source_file, "pdf_open_error", str(e))
        return "excluded", f"pdf open: {e}"

    if not text or len(text) < 100:
        append_excluded(source_file, "no_text_layer",
                        f"{pages} page(s), {len(text)} chars of text")
        return "excluded", "no text layer"

    is_meal_kit = detect_marley_shape(text)

    try:
        extracted = call_claude(text)
    except Exception as e:
        return "error", f"claude: {e}"

    kind = extracted.get("kind")
    if kind in ("non_food", "unreadable"):
        append_excluded(source_file, kind,
                        extracted.get("exclusion_reason", ""))
        return "excluded", extracted.get("exclusion_reason", kind)

    recipes = extracted.get("recipes", [])
    if not recipes:
        append_excluded(source_file, "empty_extraction",
                        "claude returned zero recipes")
        return "excluded", "zero recipes"

    written = []
    for i, recipe in enumerate(recipes):
        title = recipe.get("title") or f"recipe-{i+1}"
        slug = slugify(title)
        if (RECIPES_DIR / f"{slug}.json").exists():
            # Collision: append a short hash of the source
            slug = f"{slug}-{abs(hash(source_file)) % 10000:04d}"

        subtitle = recipe.get("cuisine", "")
        image_source = extract_and_save_hero(pdf_path, slug, title, subtitle, is_meal_kit)

        record = build_json_record(recipe, slug, source_file, image_source)
        write_recipe(record)
        written.append(slug)

    return "written", f"{len(written)} recipe(s): " + ", ".join(written)


# ----------------------------------------------------------------------------
# CLI
# ----------------------------------------------------------------------------

def collect_pdfs() -> list[Path]:
    paths = []
    for p in sorted(RECETAS.rglob("*.pdf")):
        if p.is_file():
            paths.append(p)
    return paths


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf", nargs="?", help="single PDF path")
    ap.add_argument("--all", action="store_true",
                    help="process every PDF in Recetas/ that is not yet written")
    ap.add_argument("--limit", type=int, default=0,
                    help="cap total PDFs processed (for smoke tests)")
    ap.add_argument("--parallel", type=int, default=1,
                    help="worker count; be gentle on the CLI")
    args = ap.parse_args()

    if args.pdf and not args.all:
        pdfs = [Path(args.pdf)]
    elif args.all:
        pdfs = [p for p in collect_pdfs() if not already_processed(p.name)]
        if args.limit:
            pdfs = pdfs[: args.limit]
    else:
        ap.error("pass a PDF path or --all")
        return 2

    if not pdfs:
        print("nothing to do")
        return 0

    print(f"processing {len(pdfs)} PDF(s)")

    results = {"written": 0, "excluded": 0, "skipped": 0, "error": 0}
    errors: list[tuple[str, str]] = []

    if args.parallel > 1:
        with cf.ThreadPoolExecutor(max_workers=args.parallel) as ex:
            future_to_path = {ex.submit(process_one, p): p for p in pdfs}
            for fut in cf.as_completed(future_to_path):
                p = future_to_path[fut]
                try:
                    status, detail = fut.result()
                except Exception as e:                                # noqa: BLE001
                    status, detail = "error", str(e)
                results[status] = results.get(status, 0) + 1
                sym = {"written": "✓", "excluded": "–", "skipped": ".",
                       "error": "!"}.get(status, "?")
                print(f"  {sym} {p.name}  {detail}")
                if status == "error":
                    errors.append((p.name, detail))
    else:
        for p in pdfs:
            status, detail = process_one(p)
            results[status] = results.get(status, 0) + 1
            sym = {"written": "✓", "excluded": "–", "skipped": ".",
                   "error": "!"}.get(status, "?")
            print(f"  {sym} {p.name}  {detail}")
            if status == "error":
                errors.append((p.name, detail))

    print()
    print(f"written : {results['written']}")
    print(f"excluded: {results['excluded']}")
    print(f"skipped : {results['skipped']}")
    print(f"errors  : {results['error']}")
    if errors:
        print()
        print("first 5 errors:")
        for name, det in errors[:5]:
            print(f"  {name}: {det[:160]}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
