import { Bug } from "./Bug";

let bug: Bug;

export function setup() {
  bug = new Bug(width / 2, height / 2);
}

export function draw() {
  background(0);

  bug.wrap();
  bug.wander();
  bug.render();
}
