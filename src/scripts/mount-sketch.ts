import p5 from "p5";
import { restartSketch, restoreSketchState } from "./sketch-state";

interface Sketch {
  setup?: () => void;
  draw?: () => void;
  mousePressed?: () => void;
  mouseReleased?: () => void;
  keyPressed?: () => void;
  keyReleased?: () => void;
}

export function mountSketch(sketch: Sketch) {
  const viewport = document.getElementById("viewport");
  const resetButton = document.getElementById("reset");

  if (!viewport) {
    throw new Error("Sketch viewport not found.");
  }

  Object.assign(window, sketch, {
    setup() {
      createCanvas(viewport.clientWidth, viewport.clientHeight).parent(
        viewport,
      );

      sketch.setup?.();

      restoreSketchState();

      if (resetButton instanceof HTMLButtonElement) {
        resetButton.addEventListener("click", restartSketch);
        resetButton.disabled = false;
      }

      const observer = new ResizeObserver(() => {
        const w = viewport.clientWidth;
        const h = viewport.clientHeight;
        if (w > 0 && h > 0 && (w !== width || h !== height)) {
          resizeCanvas(w, h);
        }
      });

      observer.observe(viewport);
    },
  });

  return new p5();
}
