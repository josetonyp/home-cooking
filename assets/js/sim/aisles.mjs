// Canonical aisle order for the supermarket walk. MISSION.md fixes the eight
// buckets; this file gives them a deterministic sort order so the list reads
// the same way every trip to the store.

export const AISLE_ORDER = [
  "produce",
  "protein",
  "dairy",
  "bakery",
  "pantry",
  "spices",
  "frozen",
  "other",
];

export const AISLE_LABEL = {
  produce: "Produce",
  protein: "Protein",
  dairy: "Dairy",
  bakery: "Bakery",
  pantry: "Pantry",
  spices: "Spices",
  frozen: "Frozen",
  other: "Other",
};

export function aisleRank(aisle) {
  const i = AISLE_ORDER.indexOf(String(aisle || "other").toLowerCase());
  return i === -1 ? AISLE_ORDER.length : i;
}
