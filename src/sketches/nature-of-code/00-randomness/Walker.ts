export class Walker {
  x: number;
  y: number;
  tx: number;
  ty: number;

  constructor() {
    this.x = width / 2;
    this.y = height / 2;
    this.tx = 0;
    this.ty = 10000;
  }

  show() {
    stroke(255);
    point(this.x, this.y);
  }

  stepNoise() {
    this.x = map(noise(this.tx), 0, 1, 0, width);
    this.y = map(noise(this.ty), 0, 1, 0, height);

    this.tx += 0.01;
    this.ty += 0.01;
  }

  stepNoise2() {
    const maxStepSize = 3;
    const stepX = map(noise(this.tx), 0, 1, -1, 1) * maxStepSize;
    const stepY = map(noise(this.ty), 0, 1, -1, 1) * maxStepSize;

    this.x += stepX;
    this.y += stepY;

    this.tx += 0.05;
    this.ty += 0.05;
  }

  step() {
    const r = random(1);

    if (r < 0.4) {
      this.x++;
    } else if (r < 0.6) {
      this.x--;
    } else if (r < 0.8) {
      this.y++;
    } else {
      this.y--;
    }
  }
}
