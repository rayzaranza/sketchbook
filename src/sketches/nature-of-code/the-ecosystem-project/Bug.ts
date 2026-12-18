export class Bug {
  x: number;
  y: number;
  xoff = 0;
  yoff = 1000;

  constructor(x: number = 0, y: number = 0) {
    this.x = x;
    this.y = y;
  }

  wander() {
    const stepSize = 5;
    this.x += map(noise(this.xoff), 0, 1, -stepSize, stepSize);
    this.y += map(noise(this.yoff), 0, 1, -stepSize, stepSize);
    this.yoff += 0.01;
    this.xoff += 0.01;
  }

  wrap() {
    if (this.x < 0) this.x = width;
    else if (this.x > width) this.x = 0;
    if (this.y < 0) this.y = height;
    else if (this.y > height) this.y = 0;
  }

  render() {
    stroke(255);
    strokeWeight(5);
    point(this.x, this.y);
  }
}
