import type p5 from "p5";

export class Walker {
  position: p5.Vector;
  noiseOffset: p5.Vector;

  constructor() {
    this.position = createVector(width / 2, height / 2);
    this.noiseOffset = createVector(0, 1000);
  }

  show() {
    stroke(255, 50);
    strokeWeight(4);
    point(this.position.x, this.position.y);
  }

  step() {
    const maxStepSize = 3;
    const step = createVector(
      map(noise(this.noiseOffset.x), 0, 1, -1, 1),
      map(noise(this.noiseOffset.y), 0, 1, -1, 1),
    ).mult(maxStepSize);

    this.position.add(step);
    this.noiseOffset.add(0.05, 0.05);
  }
}
