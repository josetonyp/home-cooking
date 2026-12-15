// Diet classification — pure, used by both scripts/build_index.py's
// backfill (duplicated in Python) and by sim/filters.mjs at runtime.
//
// Four buckets, in strength order:
//   fish        → anything from the sea, including shellfish
//   meat        → any land animal flesh or cured products
//   vegetarian  → contains dairy, eggs, or honey, but no meat or fish
//   vegan       → no animal products at all
//
// Detection is a word-boundary match on the ingredient name against
// curated lists. If the tags already say 'vegan' or 'vegetarian' we
// trust them; otherwise ingredients decide.

export const DIET_LABELS = {
  meat: "Meat",
  fish: "Fish",
  vegetarian: "Vegetarian",
  vegan: "Vegan",
};

// Order matters in the UI; strongest classification first.
export const DIET_ORDER = ["meat", "fish", "vegetarian", "vegan"];

const MEAT_WORDS = [
  "chicken", "beef", "pork", "lamb", "veal", "turkey", "duck", "rabbit",
  "venison", "mutton", "goat", "ham", "bacon", "sausage", "sausages",
  "chorizo", "pancetta", "prosciutto", "salami", "pepperoni", "mortadella",
  "liver", "heart", "kidney", "bresaola", "jamón", "jamon", "nduja",
  "ground meat", "ground beef", "ground pork", "minced beef", "minced pork",
  "rindswurst", "rinderhack", "schinken", "speck",
];

const FISH_WORDS = [
  "fish", "salmon", "trout", "cod", "haddock", "pollock", "saithe", "tuna",
  "anchovy", "anchovies", "sardine", "sardines", "mackerel", "herring",
  "shrimp", "prawn", "prawns", "scallop", "scallops", "mussel", "mussels",
  "oyster", "oysters", "clam", "clams", "crab", "lobster", "squid", "octopus",
  "calamari", "seafood", "surimi",
  "lachs", "garnelen", "forelle",
];

const VEGETARIAN_MARKERS = [
  "cheese", "butter", "milk", "yogurt", "yoghurt", "cream", "crème fraîche",
  "creme fraiche", "sour cream", "ricotta", "mozzarella", "parmesan",
  "feta", "cottage cheese", "egg", "eggs", "honey", "ghee", "paneer",
  "käse", "quark", "schmand",
];

function hasWord(text, dict) {
  const t = String(text || "").toLowerCase();
  for (const w of dict) {
    const re = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(t)) return true;
  }
  return false;
}

// Infer diet from raw tags + ingredient names. Returns the strongest match.
export function classifyDiet({ tags = [], ingredientNames = [] } = {}) {
  const lowTags = (tags || []).map((t) => String(t).toLowerCase());
  const joinedIngs = (ingredientNames || []).join(", ").toLowerCase();

  if (hasWord(joinedIngs, FISH_WORDS)) return "fish";
  if (hasWord(joinedIngs, MEAT_WORDS)) return "meat";

  // Tags are advisory and override ONLY if ingredients did not reveal
  // flesh. A recipe tagged 'vegetarian' with 'chicken stock' in it is
  // meat, not vegetarian — the ingredients tell the truth.
  if (lowTags.includes("vegan")) return "vegan";
  if (lowTags.includes("vegetarian")) return "vegetarian";

  if (hasWord(joinedIngs, VEGETARIAN_MARKERS)) return "vegetarian";
  return "vegan";
}
