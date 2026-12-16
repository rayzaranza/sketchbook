import { applyPalette, GIFEncoder, quantize } from "gifenc";

// Acknowledge one frame at a time to keep the raw pixel queue bounded.
const gif = GIFEncoder();
self.onmessage = ({ data: { image, last } }) => {
  const { data, width, height } = image;
  const palette = quantize(data, 256);
  gif.writeFrame(applyPalette(data, palette), width, height, {
    palette,
    delay: 100,
  });
  if (last) {
    gif.finish();
    self.postMessage(new Blob([gif.bytesView()], { type: "image/gif" }));
  } else self.postMessage(null);
};
