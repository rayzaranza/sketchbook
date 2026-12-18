import { lstatSync, statSync } from "node:fs";

// Read the files at render time in dev and once at build time for the static site.
export function sketchDates(path) {
  let file;
  try {
    file = lstatSync(path);
  } catch {
    // The watcher can race a rename or removal.
    return {};
  }
  if (!file.isFile()) return {};
  const { birthtimeMs, mtimeMs, ctimeMs } = file;
  // Some filesystems report the status change time instead of a birth time.
  const ambiguous = birthtimeMs === ctimeMs && birthtimeMs !== mtimeMs;
  return {
    created: birthtimeMs > 0 && !ambiguous ? birthtimeMs : undefined,
    edited: mtimeMs > 0 ? mtimeMs : undefined,
  };
}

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
