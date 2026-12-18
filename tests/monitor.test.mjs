import assert from "node:assert/strict";
import test from "node:test";
import { createMonitor } from "../src/scripts/monitor.ts";

test("unnamed readings share the Value row alongside named readings", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const children = [];
  const monitor = createMonitor({
    ownerDocument: { createElement: () => ({}) },
    append: (...nodes) => children.push(...nodes),
  });

  monitor(0);
  monitor("Active", false);
  t.mock.timers.tick(100);
  const contents = () => children.map((node) => node.textContent);
  assert.deepEqual(contents(), ["Value", "0", "Active", "false"]);

  monitor("ready");
  t.mock.timers.tick(100);
  assert.deepEqual(contents(), ["Value", "ready", "Active", "false"]);

  monitor("Value", 42);
  monitor(false);
  t.mock.timers.tick(100);
  assert.deepEqual(contents(), ["Value", "false", "Active", "false"]);
});

test("monitor batches the latest values in registration order and stops when idle", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const children = [];
  let writes = 0;
  const monitor = createMonitor({
    ownerDocument: {
      createElement(tag) {
        return {
          tag,
          get textContent() {
            return this.text;
          },
          set textContent(value) {
            writes++;
            this.text = value;
          },
        };
      },
    },
    append: (...nodes) => children.push(...nodes),
  });

  monitor("X", 0);
  monitor("Active", false);
  t.mock.timers.tick(90);
  for (let i = 1; i <= 100; i++) monitor("X", i / 3);
  assert.equal(children.length, 0);
  t.mock.timers.tick(10);
  assert.deepEqual(
    children.map((node) => [node.tag, node.textContent]),
    [
      ["dt", "X"],
      ["dd", "33.333"],
      ["dt", "Active"],
      ["dd", "false"],
    ],
  );

  const output = children[1];
  monitor("X", 33.3331);
  t.mock.timers.tick(100);
  assert.equal(writes, 4);
  t.mock.timers.tick(950);
  monitor("X", "done");
  t.mock.timers.tick(50);
  assert.equal(writes, 4);
  t.mock.timers.tick(50);
  assert.equal(children.length, 4);
  assert.equal(output.textContent, "done");
  assert.equal(writes, 5);
});
