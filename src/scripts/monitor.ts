type Value = number | string | boolean;

type Monitor = {
  (value: Value): void;
  (label: string, value: Value): void;
};

export function createMonitor(list: HTMLElement): Monitor {
  const pending = new Map<string, Value>();
  const outputs = new Map<string, HTMLElement>();

  function flush() {
    for (const [label, value] of pending) {
      let output = outputs.get(label);
      if (!output) {
        const term = list.ownerDocument.createElement("dt");
        term.textContent = label;
        output = list.ownerDocument.createElement("dd");
        output.className = "control-value";
        list.append(term, output);
        outputs.set(label, output);
      }

      const text =
        typeof value === "number"
          ? String(Number(value.toFixed(3)))
          : String(value);
      if (output.textContent !== text) output.textContent = text;
    }
    pending.clear();
  }

  return (first: Value, value?: Value) => {
    if (!pending.size) setTimeout(flush, 100);
    if (value === undefined) pending.set("Value", first);
    else pending.set(String(first), value);
  };
}

function initMonitor() {
  const sidebar = document.getElementById("controls");
  const list = document.getElementById("monitor-list");
  if (!sidebar || !list) return;

  // Reserve space before createCanvas, even for the first call in a later event.
  sidebar.dataset.monitor = "";
  sidebar.hidden = false;
  return createMonitor(list);
}

export const monitor: Monitor =
  (import.meta.env?.DEV && initMonitor()) || (() => {});
