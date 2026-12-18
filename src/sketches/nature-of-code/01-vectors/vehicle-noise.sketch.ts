import { resolveSharpEncoderOptions } from "astro/assets/services/sharp";
import type p5 from "p5";

let mover: Vehicle;

export function setup() {
  mover = new Vehicle();
}

export function draw() {
  background(0);
  mover.wrap();
  mover.update();
  mover.show();
}

class Vehicle {
  position: p5.Vector;
  velocity: p5.Vector;
  acceleration: p5.Vector;
  size = 80;
  maxSpeed = 5;

  constructor(x = width / 2, y = height / 2) {
    this.position = createVector(x, y);
    this.velocity = createVector(0, 0);
    this.acceleration = createVector(0, 0);
  }

  update() {
    const inc = 0.01;
    this.acceleration = createVector(
      map(noise(frameCount * inc), 0, 1, -1, 1),
      map(noise(frameCount * inc + 1000), 0, 1, -1, 1),
    ).mult(0.5);
    this.position.add(this.velocity);
    this.velocity.add(this.acceleration);
    this.velocity.limit(this.maxSpeed);
    this.acceleration.mult(0);
  }

  show() {
    stroke(255);
    noFill();
    push();
    translate(this.position.x, this.position.y);
    circle(0, 0, this.size);
    pop();
  }

  wrap() {
    const s = this.size / 2;

    if (this.position.x < s) {
      this.position.x = width - s;
    }
    if (this.position.x > width - s) {
      this.position.x = s;
    }

    if (this.position.y < s) {
      this.position.y = height - s;
    }
    if (this.position.y > height - s) {
      this.position.y = s;
    }
  }
}
