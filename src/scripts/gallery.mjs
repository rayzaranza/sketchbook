import { statSync } from "node:fs";

// Read the files at render time in dev and once at build time for the static site.
export function previewFor(slug) {
  const directory = `previews/${slug.split("/").map(encodeURIComponent).join("/")}.preview`;
  function asset(name) {
    const path = `${directory}/${name}`;
    const file = statSync(`public/${path}`, {
      throwIfNoEntry: false,
    });
    if (file?.isFile()) return `/${path}?v=${file.mtimeMs.toString(36)}`;
  }
  const poster = asset("poster.webp");
  if (!poster) return;
  return { poster, video: asset("preview.webm") ?? asset("preview.mp4") };
}
