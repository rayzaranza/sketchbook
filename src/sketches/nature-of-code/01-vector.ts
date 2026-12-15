import p5 from "p5";

const viewport = document.querySelector("#viewport") as HTMLElement;
const controls = document.querySelector("#controls") as HTMLElement;

let stepSize: ReturnType<typeof createSlider>;

function setup() {
  createCanvas(viewport.clientWidth, viewport.clientHeight).parent(viewport);

  const observer = new ResizeObserver(() => {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (w !== width || h !== height) {
      resizeCanvas(w, h);
    }
  });

  observer.observe(viewport);

  const control = createDiv().class("control").parent(controls);

  createElement("label", "Step size")
    .attribute("for", "step-size")
    .parent(control);

  stepSize = createSlider(1, 20, 5, 1).id("step-size").parent(control);

  createButton("Reset")
    .parent(controls)
    .mousePressed(() => background(0));

  background(0);
}

function draw() {
  circle(random(width), random(height), Number(stepSize.value()));
}

Object.assign(window, { setup, draw });
new p5();
