export const sketchModules = import.meta.glob("/src/sketches/**/*.ts");

export function getSketches() {
  return Object.keys(sketchModules)
    .sort()
    .map((path) => {
      const slug = path.replace("/src/sketches/", "").replace(/\.ts$/, "");
      const title = (slug.split("/").pop() ?? slug)
        .replaceAll("-", " ")
        .replace(/\b[a-z]/g, (char) => char.toUpperCase());
      return { path, slug, title };
    });
}
