import { Slider } from "@scripts/controls";

let speed: Slider;
let radius: Slider;
let phase = 0;
let count: Slider;
let ringsCount: Slider;

export function setup() {
  speed = new Slider("Speed", 0.01, 1, 0.025, 0.001);
  radius = new Slider("Radius", 1, 1000, 200);
  count = new Slider("Count", 1, 200, 50);
  ringsCount = new Slider("Rings", 0, 200, 10);
}

export function draw() {
  background(0);
  stroke(255);
  strokeWeight(3);

  push();
  translate(width / 2, height / 2);

  for (let i = 0; i < ringsCount.value; i++) {
    for (let angle = 0; angle < TAU; angle += TAU / count.value) {
      const a = angle + phase;
      const n = sin(a);
      const r = n * radius.value;
      const x = cos(a * i) * r * i;
      const y = sin(a * i) * r * i;
      point(x, y);
    }
  }

  pop();
  phase += speed.value * deltaTime * 0.01;
}
