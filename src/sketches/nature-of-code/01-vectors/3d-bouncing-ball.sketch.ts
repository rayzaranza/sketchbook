import { Slider } from "@scripts/controls";
import type p5 from "p5";

export const renderer = "webgl";

let ballRadius: Slider;
let boxX: Slider;
let boxY: Slider;
let boxZ: Slider;

let ball: Ball;
let bounding: Bounding;

export function setup() {
  ballRadius = new Slider("Ball Radius", 1, 200, 50);

  boxX = new Slider("Box X", 100, 1000, 500);
  boxY = new Slider("Box Y", 100, 1000, 500);
  boxZ = new Slider("Box Z", 100, 1000, 500);

  ball = new Ball(ballRadius.value);
  bounding = new Bounding(boxX.value, boxY.value, boxZ.value);
}

export function draw() {
  background(0);
  orbitControl();
  push();

  rotateY(frameCount * 0.01);

  if (ball.radius !== ballRadius.value) {
    ball.radius = ballRadius.value;
  }

  if (bounding.size.x !== boxX.value) {
    bounding.size.x = boxX.value;
  }

  if (bounding.size.y !== boxY.value) {
    bounding.size.y = boxY.value;
  }

  if (bounding.size.z !== boxZ.value) {
    bounding.size.z = boxZ.value;
  }

  ball.collide(bounding);
  ball.update();
  ball.show();

  bounding.show();
  pop();
}

//---------------------------------------------

class Ball {
  position: p5.Vector;
  radius: number;
  velocity: p5.Vector;

  constructor(radius = 50) {
    this.position = createVector(0, 0, 0);
    this.velocity = createVector(2, 3, 1);
    this.radius = radius;
  }

  update() {
    this.position.add(this.velocity);
  }

  collide(bounding: Bounding) {
    const s = bounding.size.copy().div(2);
    const r = this.radius;

    if (this.position.x > s.x - r || this.position.x < -s.x + r) {
      this.velocity.x *= -1;
    }

    if (this.position.y > s.y - r || this.position.y < -s.y + r) {
      this.velocity.y *= -1;
    }

    if (this.position.z > s.z - r || this.position.z < -s.z + r) {
      this.velocity.z *= -1;
    }
  }

  show() {
    stroke(255);
    fill(255, 50);
    push();
    translate(this.position);
    sphere(this.radius);
    pop();
  }
}

class Bounding {
  size: p5.Vector;

  constructor(width = 500, height = 500, depth = 500) {
    this.size = createVector(width, height, depth);
  }

  show() {
    stroke("red");
    noFill();
    box(this.size.x, this.size.y, this.size.z);
  }
}
