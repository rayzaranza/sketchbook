import { mountSketch } from "../../../scripts/mount-sketch";

let stepSize: ReturnType<typeof createSlider>;

function setup() {
  background(0);

  const control = createDiv().class("control").parent("controls");

  createElement("label", "Step size")
    .attribute("for", "step-size")
    .parent(control);

  stepSize = createSlider(1, 20, 5, 1).id("step-size").parent(control);

  createButton("Reset")
    .parent("controls")
    .mousePressed(() => background(0));

  background(0);
}

function draw() {
  circle(random(width), random(height), Number(stepSize.value()));
}

mountSketch({ setup, draw });
