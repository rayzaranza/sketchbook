import type p5 from "p5";

type CheckboxElement = p5.Element & {
  checked(): boolean;
  checked(value: boolean): p5.Element;
};

type ColorPickerElement = p5.Element & {
  color(): p5.Color;
};

function createControl(label: string) {
  const container = createElement("label").class("control").parent("controls");

  createSpan(label).parent(container);

  return container;
}

export class Slider {
  readonly element: ReturnType<typeof createSlider>;

  constructor(
    label: string,
    min: number,
    max: number,
    value: number,
    step = 1,
  ) {
    this.element = createSlider(min, max, value, step);
    this.element.parent(createControl(label));
  }

  get value(): number {
    return Number(this.element.value());
  }

  set value(value: number) {
    this.element.value(value);
  }
}

export class Checkbox {
  readonly element: CheckboxElement;

  constructor(label: string, checked = false) {
    this.element = createCheckbox(label, checked) as CheckboxElement;
    this.element.parent("controls");
  }

  get value(): boolean {
    return this.element.checked();
  }

  set value(value: boolean) {
    this.element.checked(value);
  }
}

export class ColorPicker {
  readonly element: ColorPickerElement;

  constructor(label: string, value = "#ffffff") {
    this.element = createColorPicker(value) as ColorPickerElement;
    this.element.parent(createControl(label));
  }

  get value(): p5.Color {
    return this.element.color();
  }
}

export class NumberInput {
  readonly element: ReturnType<typeof createInput>;

  constructor(
    label: string,
    value: number,
    min: number,
    max: number,
    step = 1,
  ) {
    this.element = createInput(String(value), "number");

    this.element.attribute("min", String(min));
    this.element.attribute("max", String(max));
    this.element.attribute("step", String(step));
    this.element.parent(createControl(label));
  }

  get value(): number {
    return Number(this.element.value());
  }

  set value(value: number) {
    this.element.value(value);
  }
}

export function button(label: string, onClick: () => void) {
  const element = createButton(label);

  element.attribute("type", "button");
  element.parent("controls");
  element.elt.addEventListener("click", onClick);

  return element;
}
