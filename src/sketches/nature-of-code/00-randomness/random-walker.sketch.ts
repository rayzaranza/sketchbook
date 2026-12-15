import { Slider } from "@scripts/controls";
import { mountSketch } from "@scripts/mount-sketch";

let stepSize: Slider;

function setup() {
  background(0);
  stepSize = new Slider("Step Size", 1, 20, 5);
}

function draw() {
  circle(random(width), random(height), stepSize.value);
}

mountSketch({ setup, draw });
