import p5 from "p5";
import { initMedia } from "./media-actions";
import {
  beginSketchState,
  finishSketchState,
  resetParameters,
  restartSketch,
} from "./sketch-state";

export interface Sketch {
  setup?: () => void | Promise<void>;
  draw?: () => void;
  mousePressed?: () => void;
  mouseReleased?: () => void;
  keyPressed?: () => void;
  keyReleased?: () => void;
}

export function mountSketch(sketch: Sketch, slug: string) {
  const viewport = document.getElementById("viewport");
  const restartButton = document.getElementById("restart");
  const resetButton = document.getElementById("reset-parameters");

  if (!viewport) {
    throw new Error("Sketch viewport not found.");
  }

  Object.assign(window, sketch, {
    async setup() {
      // Wait for the topbar to settle before sizing an accumulating sketch.
      await document.fonts.ready;
      beginSketchState(slug, import.meta.env.DEV);
      createCanvas(viewport.clientWidth, viewport.clientHeight);

      await sketch.setup?.();
      const hasParameters = finishSketchState();
      // Standalone buttons are controls but have no resettable state.
      const controls = document.getElementById("controls");
      if (controls) {
        const hasControls = !!controls.querySelector("#control-list > *");
        const heading = document.getElementById("parameters");
        if (heading) heading.hidden = !hasControls;
        controls.hidden =
          !hasControls && !controls.hasAttribute("data-monitor");
      }
      const canvas = drawingContext.canvas;
      if (canvas instanceof HTMLCanvasElement) initMedia(canvas, slug);

      if (restartButton instanceof HTMLButtonElement) {
        restartButton.addEventListener("click", restartSketch);
        restartButton.disabled = false;
      }

      if (hasParameters && resetButton instanceof HTMLButtonElement) {
        resetButton.addEventListener("click", resetParameters);
        resetButton.hidden = false;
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

  return new p5(undefined, viewport);
}
