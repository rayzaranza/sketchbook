import { Walker } from "./Walker";

let walker: Walker;

export function setup() {
  walker = new Walker();
}

export function draw() {
  walker.step();
  walker.show();
}
