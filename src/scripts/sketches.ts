import type { Sketch } from "@scripts/mount-sketch";

export const sketchModules = import.meta.glob<Sketch>(
  "/src/sketches/**/*.sketch.ts",
);

export function formatName(name: string) {
  return name
    .replaceAll("-", " ")
    .replace(/^(\d+) +(?=\S)/, "$1 · ")
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

export function getSketches() {
  return Object.keys(sketchModules)
    .sort()
    .map((path) => {
      const slug = path
        .replace("/src/sketches/", "")
        .replace(/\.sketch\.ts$/, "");

      const parts = slug.split("/");
      const title = formatName(parts.pop() ?? slug);
      const folders = parts.map(formatName);

      return { path, slug, title, folders };
    });
}
