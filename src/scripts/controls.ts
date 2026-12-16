import type p5 from "p5";
import { registerControl } from "./sketch-state";

// A sketch importing controls needs the sidebar before createCanvas measures it.
// mountSketch checks the resulting control list after setup.
document.getElementById("controls")?.removeAttribute("hidden");

export interface ControlOptions {
  id?: string;
}

type CheckboxElement = p5.Element & {
  checked(): boolean;
  checked(value: boolean): p5.Element;
};

type ColorPickerElement = p5.Element & {
  color(): p5.Color;
};

let nextInputId = 0;

function createResetButton(label: string) {
  const reset = document.createElement("button");
  reset.type = "button";
  reset.disabled = true;
  reset.className = "control-reset";
  reset.title = `Reset ${label}`;
  reset.setAttribute("aria-label", reset.title);
  reset.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d="M3 4v6h6 M3 10a9 9 0 1 1 2 8" />
    </svg>`;
  return reset;
}

function restoreValue(input: HTMLInputElement, saved: unknown) {
  if (input.type === "checkbox") {
    if (typeof saved === "boolean") input.checked = saved;
  } else if (input.type === "color") {
    if (typeof saved === "string" && /^#[0-9a-f]{6}$/i.test(saved)) {
      input.value = saved;
    }
  } else if (typeof saved === "number" && Number.isFinite(saved)) {
    const initial = input.value;
    // Range inputs normalize to their current bounds and step automatically.
    input.valueAsNumber = saved;
    if (!input.validity.valid) input.value = initial;
  }
}

function createControl(
  label: string,
  element: p5.Element,
  options?: ControlOptions,
) {
  const container = createElement("div")
    .class("control")
    .parent("control-list");
  const header = createElement("div").class("control-header").parent(container);
  const input =
    element.elt instanceof HTMLInputElement
      ? element.elt
      : element.elt.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (!input) throw new Error(`Input not found for "${label}".`);

  if (input.type === "checkbox") {
    // Keep p5's label and nested input intact for checked().
    element.parent(header);
  } else {
    input.id = `control-${++nextInputId}`;
    const caption = document.createElement("label");
    caption.htmlFor = input.id;
    caption.textContent = label;
    header.elt.append(caption);
    element.parent(container);
  }

  const display =
    input.type === "range" ? document.createElement("span") : null;
  if (display) {
    display.className = "control-value";
    display.setAttribute("aria-hidden", "true");
    header.elt.append(display);
  }

  const reset = createResetButton(label);
  header.elt.append(reset);

  const id = options?.id?.trim() || label.trim();
  return bindControl(input, id, reset, display);
}

function bindControl(
  input: HTMLInputElement,
  id: string,
  reset: HTMLButtonElement,
  display: HTMLSpanElement | null,
) {
  const checkbox = input.type === "checkbox";
  const numeric = input.type === "number" || input.type === "range";
  const initial = checkbox ? input.checked : input.value;
  const state = registerControl(`${input.type}:${id}`);
  restoreValue(input, state?.saved);

  function syncResetButtons(isDefault: boolean) {
    if (reset.disabled === isDefault) return;
    reset.disabled = isDefault;
    const resetAll = document.getElementById("reset-parameters");
    if (resetAll instanceof HTMLButtonElement) {
      resetAll.disabled = !document.querySelector(
        "#control-list .control-reset:enabled",
      );
    }
  }

  function sync() {
    // Keep the last valid override while a number is being edited.
    if (numeric && (!input.validity.valid || !input.value)) {
      syncResetButtons(false);
      return;
    }

    const current = checkbox ? input.checked : input.value;
    const value = numeric ? input.valueAsNumber : current;
    const isDefault = numeric ? value === Number(initial) : current === initial;
    syncResetButtons(isDefault);
    if (display && display.textContent !== input.value) {
      display.textContent = input.value;
    }
    state?.update(isDefault ? undefined : value);
  }

  input.addEventListener("input", sync);
  input.addEventListener("change", sync);
  reset.addEventListener("click", () => {
    if (typeof initial === "boolean") input.checked = initial;
    else input.value = initial;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  sync();
  return sync;
}

export class Slider {
  readonly element: ReturnType<typeof createSlider>;
  private readonly sync: () => void;

  constructor(
    label: string,
    min: number,
    max: number,
    value: number,
    step = 1,
    options?: ControlOptions,
  ) {
    this.element = createSlider(min, max, value, step);
    this.sync = createControl(label, this.element, options);
  }

  get value(): number {
    return Number(this.element.value());
  }

  set value(value: number) {
    this.element.value(value);
    this.sync();
  }
}

export class Checkbox {
  readonly element: CheckboxElement;
  private readonly sync: () => void;

  constructor(label: string, checked = false, options?: ControlOptions) {
    this.element = createCheckbox(label, checked) as CheckboxElement;
    this.sync = createControl(label, this.element, options);
  }

  get value(): boolean {
    return this.element.checked();
  }

  set value(value: boolean) {
    this.element.checked(value);
    this.sync();
  }
}

export class ColorPicker {
  readonly element: ColorPickerElement;

  constructor(label: string, value = "#ffffff", options?: ControlOptions) {
    this.element = createColorPicker(value) as ColorPickerElement;
    createControl(label, this.element, options);
  }

  get value(): p5.Color {
    return this.element.color();
  }
}

export class NumberInput {
  readonly element: ReturnType<typeof createInput>;
  private readonly sync: () => void;

  constructor(
    label: string,
    value: number,
    min: number,
    max: number,
    step = 1,
    options?: ControlOptions,
  ) {
    this.element = createInput(String(value), "number");

    this.element.attribute("min", String(min));
    this.element.attribute("max", String(max));
    this.element.attribute("step", String(step));
    this.sync = createControl(label, this.element, options);
  }

  get value(): number {
    return Number(this.element.value());
  }

  set value(value: number) {
    this.element.value(value);
    this.sync();
  }
}

export function button(label: string, onClick: () => void) {
  const element = createButton(label);

  element.attribute("type", "button");
  element.parent("control-list");
  element.elt.addEventListener("click", onClick);

  return element;
}
