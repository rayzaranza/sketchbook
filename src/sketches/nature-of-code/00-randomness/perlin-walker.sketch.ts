import { Walker } from "./Walker";

let walker: Walker;

export function setup() {
  walker = new Walker();
}

export function draw() {
  // background(0);
  walker.stepNoise2();
  walker.show();
}
