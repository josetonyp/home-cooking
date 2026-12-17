// Viewport-dependent pagination for Search results. Pure — the UI reads
// page size from `pageSizeFor(window.innerWidth)` and passes the slice
// through `sliceForPage`. Breakpoints match the responsive card grid:
// 6 on phones, 9 at ≥1080 px (3-col × 3 rows), 12 at ≥1400 px (4-col × 3 rows).

export const BREAKPOINT_DESKTOP = 1080;
export const BREAKPOINT_WIDE = 1400;

export function pageSizeFor(width) {
  const w = Number(width) || 0;
  if (w >= BREAKPOINT_WIDE) return 12;
  if (w >= BREAKPOINT_DESKTOP) return 9;
  return 6;
}

export function totalPages(total, pageSize) {
  if (total <= 0 || pageSize <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page, total, pageSize) {
  const last = totalPages(total, pageSize) - 1;
  const p = Number.isFinite(page) ? Math.trunc(page) : 0;
  if (p < 0) return 0;
  if (p > last) return last;
  return p;
}

export function sliceForPage(items, page, pageSize) {
  const list = Array.isArray(items) ? items : [];
  const p = clampPage(page, list.length, pageSize);
  const start = p * pageSize;
  return list.slice(start, start + pageSize);
}
