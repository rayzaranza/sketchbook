type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface ControlState {
  value: string;
  checked?: boolean;
}

const storageKey = `sketch-state:${location.pathname}`;

function getControls() {
  return document.querySelectorAll<Control>(
    '#controls input:not([type="file"]), #controls select, #controls textarea',
  );
}

export function restartSketch() {
  const state: ControlState[] = Array.from(getControls()).map((control) => ({
    value: control.value,
    checked: control instanceof HTMLInputElement ? control.checked : undefined,
  }));

  sessionStorage.setItem(storageKey, JSON.stringify(state));
  location.reload();
}

export function restoreSketchState() {
  const stored = sessionStorage.getItem(storageKey);
  if (!stored) {
    return;
  }

  sessionStorage.removeItem(storageKey);

  const state = JSON.parse(stored) as ControlState[];
  const controls = getControls();

  controls.forEach((control, index) => {
    const saved = state[index];
    if (!saved) {
      return;
    }

    control.value = saved.value;

    if (control instanceof HTMLInputElement && saved.checked !== undefined) {
      control.checked = saved.checked;
    }
  });

  controls.forEach((control, index) => {
    if (state[index]) {
      control.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}
