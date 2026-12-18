# Sketchbook

A personal creative coding sketchbook for studying [The Nature of Code](https://natureofcode.com/) and exploring generative art, simulations and other experiments with p5.js.

Built with Astro, p5.js 2, TypeScript and CSS.

## Getting started

Use the Node.js version specified in `package.json` and install dependencies with pnpm.

```sh
pnpm install
pnpm dev
```

Open [localhost:4444](http://localhost:4444).

## Sketches

Create a sketch from the home page using **New sketch**. The default action creates an untitled experiment in `lab/`, opens the live preview and tries to open the source in VS Code. Use the dropdown to choose a name and directory instead.

On the development server, click a sketch’s title to rename it inline. Press **Enter** or select the check mark to save, or **Escape** to cancel. Saving renames the source file in its current folder, moves its preview and opens the new URL with this browser’s saved parameters. Existing links to the old URL need updating.

A numeric prefix such as `00-randomness` appears as **00 · Randomness**. The separator is added for display only.

Sketches can also be created manually anywhere under `src/sketches/`. Files ending in `.sketch.ts` are discovered automatically, including while the development server is running.

Each sketch exports p5 lifecycle functions. The canvas is created and resized by the Sketchbook, so individual sketches do not need to call `createCanvas()`.

```ts
import { Slider } from "@scripts/controls";

let size: Slider;

export function setup() {
  size = new Slider("Size", 10, 200, 80);
}

export function draw() {
  background(25);
  noStroke();
  fill(255);
  circle(mouseX, mouseY, size.value);
}
```

### Renderers

Sketches default to P2D. You can also write `export const renderer = "p2d";` explicitly. In P2D, the origin is the top-left corner of the canvas.

For 3D drawing, export `renderer` at module level. Sketchbook selects the renderer before creating the canvas. No imports are needed.

```ts
export const renderer = "webgl";

export function setup() {
  setCanvas(600, 600, "fit");
}

export function draw() {
  background(20);
  normalMaterial();
  rotateX(frameCount * 0.01);
  rotateY(frameCount * 0.02);
  box(150);
}
```

WEBGL uses the native p5 camera and transformations. With the default camera, the origin is at the center, positive x points right, positive y points down and positive z points toward you. Use `orbitControl()` in `draw()` to move the camera with the mouse.

Both renderers support `setCanvas()` and automatic sizing. For a responsive WebGL sketch, you can omit `setup()` entirely.

```ts
export const renderer = "webgl";

export function draw() {
  background(30);
  sphere(100);
}
```

### Gallery order

On the home page, choose **Name** (the default, with 2 before 10), **Recently created** or **Recently edited**. Sorting stays within each group or chapter. The browser remembers your choice in local storage.

Dates come from the `.sketch.ts` file. Creation uses filesystem birth time and edits use modification time. A duplicate gets its own dates. Saving previews and changing controls leave the order alone. Ties use name order. Files with missing or ambiguous dates appear last in name order.

Birth time support varies across Linux and WSL filesystems. Replacing a file can reset its birth time. Static builds capture the dates available at build time. Git does not preserve original timestamps, so a fresh checkout can reflect checkout order. Use **Name** for consistent ordering across checkouts.

### Canvas size

By default, the canvas fills the viewport and its logical dimensions follow the available space. A sketch with just `draw()` works too.

For a fixed logical size, call the global `setCanvas(width, height?, mode?)` at the start of `setup()`, before drawing. No import is needed. Dimensions must be positive, finite integers. Height defaults to width and mode defaults to `"actual"`.

```ts
export function setup() {
  setCanvas(200, 400, "fit");
  background(25);
  circle(width / 2, height / 2, 100);
  noLoop();
}
```

- `setCanvas(400)` creates a 400 × 400 square.
- `setCanvas(200, 400)` displays the canvas at **Actual size** (200 × 400 CSS pixels). Scroll to reach any part that doesn't fit.
- `setCanvas(200, 400, "fit")` scales the canvas up or down to fit the viewport while preserving its proportions.

Use the top bar to switch between **Actual size** and **Fit** on fixed canvases. Switching modes or resizing the window preserves the drawing, logical coordinates and pixel density. Restarting restores the mode from `setup()`. Exports and previews use the original canvas buffer regardless of display scale.

### Controls

The shared controls module provides `Slider`, `Checkbox`, `ColorPicker`, `NumberInput` and `button()`.

The **Parameters** section appears only for sketches that create controls. Import controls at the top of the sketch and create them in `setup()` so the canvas starts at the right size. Conditional or dynamic imports can cause a resize when setup finishes.

Control values persist across code changes and reloads during development. An individual reset restores just that control; **Restart** starts the sketch again with its current parameters, and **Reset all** restores the defaults and restarts the sketch.

### Monitor

During development, import `monitor` at the top of the sketch to reserve sidebar space before the canvas is sized. Call it in `setup()`, `draw()` or an event handler with a number, string or boolean.

```ts
import { monitor } from "@scripts/monitor";

export function draw() {
  monitor(mouseX);
  monitor("FPS", frameRate());
}
```

Use `monitor(value)` for a quick check. All unnamed calls update the same **Value** row. Use `monitor(label, value)` to track several readings at once.

**Monitor** shows the latest value for each label about ten times per second, even if drawing stops with `noLoop()`. Values clear on restart or reload. In production, `monitor()` does nothing.

### Capturing results

- **Capture preview** requires WebP encoding and generates a lightweight poster. Looping sketches also get a short video when recording is supported. Captures are saved to `public/previews/<slug>.preview/`.
- **Export** saves an image, GIF or video as a normal browser download, using the available canvas resolution and supported capture formats.
- Animated gallery previews play automatically while visible, pause offscreen and respect reduced-motion preferences.

Video recording runs in real time. Available formats and recording performance depend on the browser and the sketch.

### Local authoring

Creating and duplicating sketches, opening their source in VS Code, capturing gallery previews and deleting sketches are available only on the development server. Opening source files requires the `code` command to be available in the local environment.

Use the **More sketch actions** (•••) button in the top bar to open the source in VS Code, duplicate the sketch or delete it. **Delete sketch** removes the sketch file, its generated preview and its saved parameters after confirmation. Uncommitted files may not be recoverable. Auxiliary files are left untouched.

**Duplicate sketch** copies only the saved `.sketch.ts` file into the same directory, opens the copy in VS Code and takes you to its page. The copy starts with default parameters and no preview. For example, `walker` becomes `walker-001`, and `01-random-walk-009` becomes `01-random-walk-010`. Existing names are skipped. Click the new title to rename it.

The gallery, sketch controls and media exports also work in the static production build.

## Project structure

```text
src/
  sketches/
    lab/             Free experiments
    nature-of-code/  Exercises organized by chapter
  scripts/           Shared sketch runtime and controls
  components/        Interface components
  layouts/           Page layouts
  pages/             Gallery and sketch routes
  styles/            Global styles
integrations/
  local-authoring/   Development-only filesystem operations
public/
  previews/          Generated gallery covers
tests/              Regression tests
```

## Commands

| Command        | Description                  |
| -------------- | ---------------------------- |
| `pnpm dev`     | Start the development server |
| `pnpm check`   | Check Astro and TypeScript   |
| `pnpm lint`    | Run Biome checks             |
| `pnpm format`  | Format source files          |
| `pnpm test`    | Run regression tests         |
| `pnpm build`   | Generate the static site     |
| `pnpm preview` | Preview the production build |
