import p5 from "p5";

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
  size = 40;
  maxSpeed = 10;

  constructor(x = width / 2, y = height / 2) {
    this.position = createVector(x, y);
    this.velocity = createVector(0, 0);
    this.acceleration = createVector(0, 0);
  }

  update() {
    this.acceleration = p5.Vector.random2D();
    this.acceleration.mult(random(2));
    this.position.add(this.velocity);
    this.velocity.add(this.acceleration);
    this.velocity.limit(this.maxSpeed);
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
