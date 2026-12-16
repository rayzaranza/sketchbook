import assert from "node:assert/strict";
import test from "node:test";
import { gifSeconds, imageBlob, videoFormats } from "../src/scripts/media.ts";
import { previewSize } from "../src/scripts/preview.ts";

test("preview dimensions keep aspect ratio and never enlarge the source", () => {
  assert.deepEqual(previewSize(1920, 1080), { width: 640, height: 360 });
  assert.deepEqual(previewSize(1080, 1920), { width: 360, height: 640 });
  assert.deepEqual(previewSize(321, 251), { width: 321, height: 251 });
  assert.deepEqual(previewSize(4096, 1), { width: 640, height: 1 });
});

test("GIF duration accounts for the physical pixel budget", () => {
  assert.equal(gifSeconds(640, 480), 5);
  assert.equal(gifSeconds(3840, 2160), 1);
  assert.equal(gifSeconds(7680, 4320), 0);
});

test("unsupported video and image formats do not produce mislabeled downloads", async () => {
  assert.deepEqual(videoFormats(), []);
  const canvas = {
    toBlob(callback) {
      callback(new Blob(["png"], { type: "image/png" }));
    },
  };
  await assert.rejects(imageBlob(canvas, "image/webp"), /unavailable/);
  assert.equal((await imageBlob(canvas, "image/png")).type, "image/png");
});
