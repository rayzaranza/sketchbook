import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sketchDates } from "../src/scripts/gallery.mjs";
import { compareSketches } from "../src/scripts/gallery-order.ts";

test("gallery uses natural names, newest dates first and names for ties", () => {
  const cards = [
    { name: "Walk 10", created: "100", edited: "200" },
    { name: "Walk 2", created: "100", edited: "100" },
    { name: "Walk 3", created: "200", edited: "100" },
    { name: "Walk 1" },
  ];
  const sorted = (order) =>
    cards
      .toSorted((a, b) => compareSketches(a, b, order))
      .map((card) => card.name);
  assert.deepEqual(sorted("name"), ["Walk 1", "Walk 2", "Walk 3", "Walk 10"]);
  assert.deepEqual(sorted("created"), [
    "Walk 3",
    "Walk 2",
    "Walk 10",
    "Walk 1",
  ]);
  assert.deepEqual(sorted("edited"), ["Walk 10", "Walk 2", "Walk 3", "Walk 1"]);
});

test("gallery reads the current source timestamps and tolerates missing files", (t) => {
  const root = mkdtempSync(join(tmpdir(), "gallery-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "test.sketch.ts");
  assert.deepEqual(sketchDates(file), {});
  writeFileSync(file, "export function setup() {}");
  const before = sketchDates(file);
  const stat = statSync(file);
  assert.equal(before.edited, stat.mtimeMs);
  if (before.created) assert.equal(before.created, stat.birthtimeMs);
  writeFileSync(join(root, "poster.webp"), "preview");
  assert.deepEqual(sketchDates(file), before);
  utimesSync(file, 1, 12345);
  const after = sketchDates(file);
  assert.equal(after.edited, 12345000);
  if (after.created) assert.equal(after.created, stat.birthtimeMs);
});
