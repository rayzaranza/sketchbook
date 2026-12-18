import { Slider } from "@scripts/controls";
import type p5 from "p5";

let position: p5.Vector;
let velocity: p5.Vector;
let size: Slider;

export function setup() {
  position = createVector(width / 2, height / 2);
  velocity = createVector(4, 3);
  size = new Slider("Size", 1, 300, 10);
}

export function draw() {
  background(0);
  stroke(255);
  noFill();
  const s = size.value / 2;

  position.add(velocity);

  if (position.x > width - s || position.x < s) {
    velocity.x *= -1;
  }
  if (position.y > height - s || position.y < s) {
    velocity.y *= -1;
  }

  circle(position.x, position.y, size.value);
}
