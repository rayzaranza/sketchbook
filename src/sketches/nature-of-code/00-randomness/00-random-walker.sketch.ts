import { Walker } from "./Walker";

let walker: Walker;

export function setup() {
  background(0);
  walker = new Walker();
}

export function draw() {
  walker.step();
  walker.show();
}
