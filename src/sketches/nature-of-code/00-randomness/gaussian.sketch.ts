import { Slider } from "@scripts/controls";

let deviation: Slider;
let xMean: Slider;
let yMean: Slider;
let colorMean: Slider;

export function setup() {
  deviation = new Slider("Deviation", 0, 100, 60);
  xMean = new Slider("X Mean", -width / 2, width / 2, 0);
  yMean = new Slider("Y Mean", -height / 2, height / 2, 0);
  colorMean = new Slider("Color Mean", 0, 255, 100);
}

export function draw() {
  noStroke();

  const x = randomGaussian(xMean.value, deviation.value);
  const y = randomGaussian(yMean.value, deviation.value);

  const color = {
    r: randomGaussian(colorMean.value, deviation.value),
    g: randomGaussian(colorMean.value, deviation.value),
    b: randomGaussian(colorMean.value, deviation.value),
  };

  fill(color.r, color.g, color.b);
  translate(width / 2, height / 2);
  circle(x, y, 50);
}
