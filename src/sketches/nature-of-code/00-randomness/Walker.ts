export class Walker {
  x: number;
  y: number;

  constructor() {
    this.x = width / 2;
    this.y = height / 2;
  }

  show() {
    stroke(255);
    point(this.x, this.y);
  }

  step() {
    const xStep = random(-1, 1);
    const yStep = random(-1, 1);
    this.x += xStep;
    this.y += yStep;
  }
}
