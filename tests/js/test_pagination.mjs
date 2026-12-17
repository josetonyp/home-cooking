import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  pageSizeFor,
  totalPages,
  clampPage,
  sliceForPage,
} from "../../assets/js/sim/pagination.mjs";

test("pageSizeFor returns 6 on mobile widths", () => {
  assert.equal(pageSizeFor(0), 6);
  assert.equal(pageSizeFor(375), 6);
  assert.equal(pageSizeFor(1079), 6);
});

test("pageSizeFor returns 9 at ≥1080 and 12 at ≥1400", () => {
  assert.equal(pageSizeFor(1080), 9);
  assert.equal(pageSizeFor(1399), 9);
  assert.equal(pageSizeFor(1400), 12);
  assert.equal(pageSizeFor(1920), 12);
});

test("totalPages covers partial last page", () => {
  assert.equal(totalPages(0, 6), 1);
  assert.equal(totalPages(5, 6), 1);
  assert.equal(totalPages(6, 6), 1);
  assert.equal(totalPages(7, 6), 2);
  assert.equal(totalPages(26, 9), 3);
});

test("clampPage guards against negative and overflow", () => {
  assert.equal(clampPage(-1, 20, 6), 0);
  assert.equal(clampPage(99, 20, 6), 3); // ceil(20/6)=4 → last=3
  assert.equal(clampPage(2, 20, 6), 2);
});

test("sliceForPage returns the correct window and clamps bad input", () => {
  const items = Array.from({ length: 14 }, (_, i) => i);
  assert.deepEqual(sliceForPage(items, 0, 6), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(sliceForPage(items, 1, 6), [6, 7, 8, 9, 10, 11]);
  assert.deepEqual(sliceForPage(items, 2, 6), [12, 13]);
  assert.deepEqual(sliceForPage(items, 99, 6), [12, 13]); // clamps to last
  assert.deepEqual(sliceForPage([], 0, 6), []);
});
