import { Slider } from "@scripts/controls";

let noiseIncrement: Slider;
let detail: Slider;
let minHue: Slider;
let maxHue: Slider;
let timeIncrement: Slider;

export function setup() {
  setCanvas(100, 100, "fit");
  pixelDensity(1);

  colorMode(OKLCH);

  noiseIncrement = new Slider("Noise Increment", 0.001, 0.1, 0.01, 0.001);
  timeIncrement = new Slider("Time Increment", 0.001, 0.1, 0.01, 0.001);

  detail = new Slider("Detail", 1, 10, 2, 1);

  minHue = new Slider("Min Hue", 0, 360, 100);
  maxHue = new Slider("Max Hue", 0, 360, 200);
}

let zoff = 0.0;

export function draw() {
  loadPixels();
  noiseDetail(detail.value);

  let xoff = 0.0;
  for (let x = 0; x < width; x++) {
    let yoff = 0.0;
    for (let y = 0; y < height; y++) {
      const n = noise(xoff, yoff, zoff);
      const lightness = map(n, 0, 1, 0, 255);
      const hue = map(n, 0, 1, minHue.value, maxHue.value);
      const col = color(lightness, 255, hue);
      set(x, y, col);
      yoff += noiseIncrement.value;
    }
    xoff += noiseIncrement.value;
  }

  updatePixels();

  zoff += timeIncrement.value;
}
