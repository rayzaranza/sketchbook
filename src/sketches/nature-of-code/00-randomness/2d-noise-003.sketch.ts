import { Slider } from "@scripts/controls";
export const renderer = "webgl";

let h: Slider;
let w: Slider;
let size: Slider;

let cols: number;
let rows: number;

let z: number[][] = [];

let zoff = 0;

export function setup() {
  w = new Slider("Width", 1, 1000, 200, 10);
  h = new Slider("Height", 1, 1000, 200, 10);
  size = new Slider("Size", 10, 100, 50, 10);

  angleMode(DEGREES);
}

export function draw() {
  background(0);
  stroke(255);
  // noFill();
  fill(255, 20);
  orbitControl();
  strokeWeight(0.2);
  cols = floor(w.value / size.value);
  rows = floor(h.value / size.value);
  z = make2DArray(cols, rows);
  push();

  rotateX(90);

  let xoff = 0;
  for (let i = 0; i < cols; i++) {
    let yoff = 0;
    for (let j = 0; j < rows; j++) {
      z[i][j] = map(noise(xoff, yoff, zoff), 0, 1, -100, 100);
      yoff += 0.1;
    }
    xoff += 0.1;
  }

  for (let x = 0; x < z.length - 1; x++) {
    beginShape(QUAD_STRIP);
    for (let y = 0; y < z[x].length; y++) {
      const xCoordinate = x * size.value - w.value / 2;
      const yCoordinate = y * size.value - h.value / 2;
      vertex(xCoordinate, yCoordinate, z[x][y]);
      vertex(xCoordinate + size.value, yCoordinate, z[x + 1][y]);
    }

    endShape();
  }

  pop();

  zoff += 0.01;
}

function make2DArray(cols: number, rows: number) {
  const arr = new Array(cols);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = new Array(rows);
  }
  return arr;
}
