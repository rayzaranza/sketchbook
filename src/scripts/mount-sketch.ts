import p5 from "p5";
import { initMedia } from "./media-actions";
import {
  beginSketchState,
  finishSketchState,
  resetParameters,
  restartSketch,
} from "./sketch-state";

type CanvasMode = "actual" | "fit";

declare global {
  /** Call at the start of setup(), before drawing. Defaults to a square at actual size. */
  function setCanvas(width: number, height?: number, mode?: CanvasMode): void;
}

export interface Sketch {
  renderer?: "p2d" | "webgl";
  setup?: () => void | Promise<void>;
  draw?: () => void;
  mousePressed?: () => void;
  mouseReleased?: () => void;
  keyPressed?: () => void;
  keyReleased?: () => void;
}

export function mountSketch(
  { renderer = "p2d", ...sketch }: Sketch,
  slug: string,
) {
  if (renderer !== "p2d" && renderer !== "webgl") {
    throw new TypeError(
      `Invalid renderer "${renderer}" for ${slug}. Expected "p2d" or "webgl".`,
    );
  }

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
      createCanvas(
        viewport.clientWidth,
        viewport.clientHeight,
        renderer === "webgl" ? WEBGL : P2D,
      );

      let initialMode: CanvasMode | undefined;
      let settingUp = true;
      window.setCanvas = (w, h = w, mode = "actual") => {
        if (!settingUp) throw new Error("Call setCanvas() during setup().");
        if (!Number.isInteger(w) || w <= 0 || !Number.isInteger(h) || h <= 0) {
          throw new RangeError("Canvas dimensions must be positive integers.");
        }
        if (mode !== "actual" && mode !== "fit") {
          throw new TypeError('Canvas mode must be "actual" or "fit".');
        }
        resizeCanvas(w, h, true);
        initialMode = mode;
      };
      try {
        await sketch.setup?.();
      } finally {
        settingUp = false;
      }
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

      if (initialMode && canvas instanceof HTMLCanvasElement) {
        initFixedCanvas(viewport, canvas, initialMode);
        return;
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

function initFixedCanvas(
  viewport: HTMLElement,
  canvas: HTMLCanvasElement,
  initialMode: CanvasMode,
) {
  const select = document.querySelector<HTMLSelectElement>("#canvas-mode");
  if (!select) throw new Error("Canvas mode selector not found.");
  select.value = initialMode;
  select.hidden = false;

  const present = () => {
    viewport.dataset.mode = select.value;
    const scale =
      select.value === "fit"
        ? Math.min(viewport.clientWidth / width, viewport.clientHeight / height)
        : 1;
    // p5 maps pointer events using integer scrollWidth and scrollHeight.
    canvas.style.width = `${Math.max(1, Math.round(width * scale))}px`;
    canvas.style.height = `${Math.max(1, Math.round(height * scale))}px`;
  };
  select.addEventListener("change", present);
  new ResizeObserver(present).observe(viewport);
  present();
}
