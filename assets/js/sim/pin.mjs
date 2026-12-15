// Pure PIN check. Client-side obfuscation only — see MISSION §"Hard invariants"
// invariant #2: this is NOT real auth. The PIN is readable by anyone who views
// source. The check here matches a configured value; no storage, no hashing.

export function verifyPin(configured, entered) {
  const a = String(configured || "");
  const b = String(entered || "");
  // length check first so the comparison below doesn't short-circuit on length
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidPinFormat(entered) {
  return /^\d{4,6}$/.test(String(entered || ""));
}
