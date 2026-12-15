const randomCounts: number[] = [];
const total = 20;

export function setup() {
  for (let i = 0; i < total; i++) {
    randomCounts[i] = 0;
  }
}

export function draw() {
  background(0);

  const index = floor(random(randomCounts.length));
  randomCounts[index]++;

  stroke(255);
  fill(10);

  const w = width / randomCounts.length;

  for (let x = 0; x < randomCounts.length; x++) {
    rect(x * w, height - randomCounts[x], w - 1, randomCounts[x]);
  }
}
