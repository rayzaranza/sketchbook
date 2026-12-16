import assert from "node:assert/strict";
import test from "node:test";
import {
  beginSketchState,
  clearSketchState,
  finishSketchState,
  registerControl,
  renameSketchState,
} from "../src/scripts/sketch-state.ts";

function mockStorage(name) {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: storage,
  });
  return data;
}

const key = "sketchbook:controls:v1:example";

test("setup changes and obsolete entries commit only on success", () => {
  const data = mockStorage("localStorage");
  const original = '{"range:A":10,"range:B":20}';
  data.set(key, original);

  beginSketchState("example", true);
  registerControl("range:B").update(30);
  assert.equal(data.get(key), original);

  // A reload after failed setup must still find the original values.
  beginSketchState("example", true);
  const control = registerControl("range:B");
  assert.equal(control.saved, 20);
  control.update(control.saved);
  finishSketchState();
  assert.equal(data.get(key), '{"range:B":20}');
});

test("zero and false survive reload and reset independently", () => {
  const data = mockStorage("localStorage");
  data.set(key, "invalid JSON");
  beginSketchState("example", true);
  const number = registerControl("number:Count");
  const grid = registerControl("checkbox:Grid");
  finishSketchState();
  assert.equal(data.has(key), false);
  number.update(0);
  grid.update(false);

  beginSketchState("example", true);
  const restoredGrid = registerControl("checkbox:Grid");
  assert.equal(restoredGrid.saved, false);
  restoredGrid.update(restoredGrid.saved);
  const restoredNumber = registerControl("number:Count");
  assert.equal(restoredNumber.saved, 0);
  restoredNumber.update(restoredNumber.saved);
  finishSketchState();
  restoredNumber.update(undefined);
  assert.equal(data.get(key), '{"checkbox:Grid":false}');
  restoredGrid.update(undefined);
  assert.equal(data.has(key), false);
});

test("production consumes the restart snapshot only after successful setup", () => {
  const data = mockStorage("sessionStorage");
  data.set(key, '{"range:A":0}');
  beginSketchState("example", false);
  const control = registerControl("range:A");
  assert.equal(control.saved, 0);
  control.update(1);
  assert.equal(data.has(key), true);
  finishSketchState();
  control.update(2);
  assert.equal(data.has(key), false);
});

test("deletion clears only the selected sketch and does not revive stale controls", () => {
  const local = mockStorage("localStorage");
  const session = mockStorage("sessionStorage");
  for (const storage of [local, session]) {
    storage.set(key, '{"range:A":42}');
    storage.set(`${key}-other`, "keep");
  }
  beginSketchState("example", true);
  const old = registerControl("range:A");
  finishSketchState();
  old.update(42);
  clearSketchState("example");
  old.update(9);
  for (const storage of [local, session]) {
    assert.equal(storage.has(key), false);
    assert.equal(storage.get(`${key}-other`), "keep");
  }
  beginSketchState("example", true);
  assert.equal(registerControl("range:A").saved, undefined);
});

test("rename transfers saved controls and future changes to the new slug", () => {
  const local = mockStorage("localStorage");
  const session = mockStorage("sessionStorage");
  beginSketchState("example", true);
  const slider = registerControl("range:A");
  finishSketchState();
  slider.update(17);
  session.set(key, "session");
  renameSketchState("example", "new");
  const next = "sketchbook:controls:v1:new";
  assert.equal(local.get(next), '{"range:A":17}');
  assert.equal(session.get(next), "session");
  slider.update(20);
  assert.equal(local.get(next), '{"range:A":20}');
  assert(!local.has(key));
  assert(!session.has(key));
});
